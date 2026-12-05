import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Card, Checkbox, ErrorState, LoadingState, Select } from '../../components';
import Tooltip from '../../components/ui/Tooltip';
import rolePermissionService from '../../services/rolePermissionService';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { getErrorMessage } from '../../utils/apiError';
import { updated } from '../../constants/messages';
import { useRegisterSettingsSave } from './settingsSaveContext';

const ACTION_COLS = [{ key: 'view' }, { key: 'create' }, { key: 'edit' }, { key: 'delete' }];

const permKey = (itemKey, action) => `${itemKey}.${action}`;

const titleize = (slug) => (slug || '').replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
const baseLabel = (bases, slug) => bases.find((b) => b.slug === slug)?.label || titleize(slug);
const baseDescription = (bases, slug) => bases.find((b) => b.slug === slug)?.description || '';

/**
 * Settings → Role & Permission Settings.
 *
 * Two-pane editor: roles on the left (add / rename / delete), and the selected
 * role's granular permissions on the right — View / Create / Edit / Delete per
 * page, grouped by navigation area, with per-group select-all. The Organization
 * owner is locked to full access. Saved per organization.
 */
export default function RolePermissionsTab() {
  const { t } = useTranslation('settings');
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [catalog, setCatalog] = useState([]);
  const [roles, setRoles] = useState([]); // [{ id, slug, label, is_system, is_owner, base_role, permissions }]
  const [bases, setBases] = useState([]); // [{ slug, label, description }] — base-role (ceiling) options
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // Inline-only: the blocking "couldn't load roles" notice. Save feedback +
  // validation go through the global toast.
  const [loadError, setLoadError] = useState(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const res = await rolePermissionService.get();
      const d = res.data || {};
      setCatalog(d.catalog || []);
      // Client members only use the Client Portal, so the internal-page matrix
      // doesn't apply to them — hide that role from the editor.
      setRoles((d.roles || []).filter((r) => r.slug !== 'client'));
      setBases(d.bases || []);
    } catch (err) {
      setLoadError(getErrorMessage(err, { action: 'load', entity: 'role permissions' }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const allKeys = useMemo(
    () => catalog.flatMap((g) => g.items.flatMap((it) => it.actions.map((a) => permKey(it.key, a.key)))),
    [catalog]
  );
  const emptyPerms = () => Object.fromEntries(allKeys.map((k) => [k, false]));

  const role = roles[selectedIdx] || null;

  const updateSelected = (mutator) => {
    setRoles((rs) => rs.map((r, i) => (i === selectedIdx ? mutator(r) : r)));
  };
  const setManyPerms = (patch) => updateSelected((r) => ({ ...r, permissions: { ...r.permissions, ...patch } }));

  const supports = (item, action) => item.actions.some((a) => a.key === action);

  // Can this role's base ever reach the page/action? (The server's ceiling —
  // routes for HR, Automation, admin Settings… only admit some bases.) Cells it
  // can't reach are shown locked: ticking them could never take effect.
  const reachable = (item, action) => {
    if (!role || role.is_owner) return true;
    const reach = item.action_reach?.[action] || item.reach;
    return !reach || reach.includes(role.base_role || 'employee');
  };
  const usable = (item, action) => supports(item, action) && reachable(item, action);

  const toggleCell = (item, action) => {
    if (role.is_owner || !usable(item, action)) return;
    const k = permKey(item.key, action);
    setManyPerms({ [k]: !role.permissions[k] });
  };

  // Toggle one action across every page in a group that supports it.
  const toggleGroupAction = (group, action) => {
    if (role.is_owner) return;
    const keys = group.items.filter((it) => usable(it, action)).map((it) => permKey(it.key, action));
    if (keys.length === 0) return;
    const allOn = keys.every((k) => role.permissions[k]);
    setManyPerms(Object.fromEntries(keys.map((k) => [k, !allOn])));
  };

  const groupKeys = (group) => group.items.flatMap((it) => it.actions.filter((a) => reachable(it, a.key)).map((a) => permKey(it.key, a.key)));

  const toggleGroupAll = (group) => {
    if (role.is_owner) return;
    const keys = groupKeys(group);
    const allOn = keys.every((k) => role.permissions[k]);
    setManyPerms(Object.fromEntries(keys.map((k) => [k, !allOn])));
  };

  // "Enable all" only grants what this role can actually reach.
  const setAll = (val) => updateSelected((r) => ({
    ...r,
    permissions: Object.fromEntries(catalog.flatMap((g) => g.items.flatMap((it) => it.actions.map((a) => (
      [permKey(it.key, a.key), val && reachable(it, a.key)]
    ))))),
  }));

  // tri-state helper for a set of keys: 'all' | 'some' | 'none'
  const stateOf = (keys) => {
    if (keys.length === 0) return 'none';
    const on = keys.filter((k) => role.permissions[k]).length;
    return on === 0 ? 'none' : on === keys.length ? 'all' : 'some';
  };

  /* ----------------------------- role management -------------------------- */

  const selectRole = (idx) => { setSelectedIdx(idx); };
  const renameRole = (idx, label) => { setRoles((rs) => rs.map((r, i) => (i === idx ? { ...r, label } : r))); };
  const setBase = (idx, base_role) => { setRoles((rs) => rs.map((r, i) => (i === idx ? { ...r, base_role } : r))); };
  const addRole = () => {
    // Start from the base's starter set (General pages + company basics) so a
    // person given a brand-new role lands on a working Dashboard, not Access Denied.
    const starter = bases.find((b) => b.slug === 'employee')?.starter_permissions;
    setRoles((rs) => {
      const next = [...rs, { id: null, slug: null, label: '', is_system: false, is_owner: false, base_role: 'employee', permissions: starter ? { ...starter } : emptyPerms() }];
      setSelectedIdx(next.length - 1);
      return next;
    });
  };
  const deleteRole = async (idx) => {
    const target = roles[idx];
    const ok = await confirm({
      title: t('roles.deleteTitle'),
      message: t('roles.deleteMessage', { name: target?.label || t('roles.roleFallback') }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    setRoles((rs) => rs.filter((_, i) => i !== idx));
    setSelectedIdx((cur) => (idx < cur ? cur - 1 : idx === cur ? Math.max(0, cur - 1) : cur));
    // Nothing is persisted until Save Changes — don't claim "deleted" yet.
    toast.success(t('roles.removedPendingSave'));
  };

  const handleSave = async () => {
    const cleaned = roles.map((r) => ({ ...r, label: (r.label || '').trim() }));
    if (cleaned.some((r) => !r.label)) {
      toast.error(t('roles.nameRequired'));
      return;
    }
    setSaving(true);
    try {
      const res = await rolePermissionService.update(
        cleaned.map((r) => ({ id: r.id ?? undefined, label: r.label, base_role: r.base_role, permissions: r.permissions }))
      );
      const d = res.data || {};
      if (d.roles) setRoles(d.roles.filter((r) => r.slug !== 'client'));
      if (d.catalog) setCatalog(d.catalog);
      if (d.bases) setBases(d.bases);
      setSelectedIdx((cur) => Math.min(cur, (d.roles?.length || 1) - 1));
      toast.success(updated(t('roles.entity')));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'role permissions' }));
    } finally {
      setSaving(false);
    }
  };

  useRegisterSettingsSave(handleSave, { saving });

  if (loading) {
    return (
      <Card className="max-w-none">
        <LoadingState message={t('roles.loading')} />
      </Card>
    );
  }

  if (loadError) {
    return (
      <Card className="max-w-none">
        <ErrorState message={loadError} onRetry={load} />
      </Card>
    );
  }

  return (
    <Card className="w-full">
      <ConfirmDialogEl />

      <div className="flex flex-col gap-4 lg:flex-row">
        {/* ── Roles list ── */}
        <aside className="w-full flex-shrink-0 lg:w-52 xl:w-56">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('roles.title')}</h3>
            <span className="text-xs text-slate-400">{roles.length}</span>
          </div>
          <div className="space-y-1">
            {roles.map((r, i) => {
              const active = i === selectedIdx;
              return (
                <div
                  key={r.id ?? `new-${i}`}
                  className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 transition-colors ${
                    active ? 'border-primary-200 bg-primary-50' : 'border-transparent hover:bg-slate-50'
                  }`}
                >
                  {r.is_owner ? (
                    <button type="button" onClick={() => selectRole(i)} className="flex flex-1 items-center gap-1.5 text-start text-sm font-medium text-slate-800">
                      {r.label}
                      <svg className="h-3.5 w-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 0h10.5a2.25 2.25 0 0 1 2.25 2.25v6a2.25 2.25 0 0 1-2.25 2.25H6.75a2.25 2.25 0 0 1-2.25-2.25v-6a2.25 2.25 0 0 1 2.25-2.25Z" />
                      </svg>
                    </button>
                  ) : (
                    <input
                      value={r.label}
                      onFocus={() => selectRole(i)}
                      onClick={() => selectRole(i)}
                      onChange={(e) => renameRole(i, e.target.value)}
                      placeholder={t('roles.namePlaceholder')}
                      aria-label={r.label ? t('roles.nameWithValue', { name: r.label }) : t('roles.namePlaceholder')}
                      className={`flex-1 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-medium text-slate-800 placeholder-slate-400 focus:border-primary-300 focus:bg-white focus:outline-none ${active ? '' : 'hover:border-slate-200'}`}
                    />
                  )}
                  {!r.is_owner && (
                    <Tooltip title={t('roles.deleteTitle')} description={t('roles.deleteDescription')}>
                      <button
                        type="button"
                        onClick={() => deleteRole(i)}
                        aria-label={t('roles.deleteAria', { name: r.label || t('roles.roleFallback') })}
                        className="flex-shrink-0 text-slate-300 transition-colors hover:text-red-500"
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                          <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
                        </svg>
                      </button>
                    </Tooltip>
                  )}
                </div>
              );
            })}
          </div>
          <Tooltip title={t('roles.addTitle')} description={t('roles.addDescription')}>
            <button
              type="button"
              onClick={addRole}
              className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-sm font-medium text-primary-600 transition-colors hover:border-primary-300 hover:bg-primary-50"
            >
              <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
              {t('roles.add')}
            </button>
          </Tooltip>
        </aside>

        {/* ── Permissions for the selected role ── */}
        <section className="min-w-0 flex-1">
          {role && (
            <>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-800">
                  {role.label || t('roles.untitled')} <span className="font-normal text-slate-400">{t('roles.permissionsSuffix')}</span>
                </h3>
                {role.is_owner ? (
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium uppercase tracking-wide text-slate-500">{t('roles.fullAccess')}</span>
                ) : (
                  <div className="flex items-center gap-2 text-xs">
                    <Tooltip title={t('roles.enableAll')} description={t('roles.enableAllDescription')}>
                      <button type="button" onClick={() => setAll(true)} className="font-medium text-primary-600 hover:underline">{t('roles.enableAllAction')}</button>
                    </Tooltip>
                    <span className="text-slate-300">·</span>
                    <Tooltip title={t('roles.clearAll')} description={t('roles.clearAllDescription')}>
                      <button type="button" onClick={() => setAll(false)} className="font-medium text-slate-500 hover:underline">{t('roles.clearAllAction')}</button>
                    </Tooltip>
                  </div>
                )}
              </div>

              {/* Based-on (access ceiling) — only meaningful for non-owner roles. */}
              {!role.is_owner && (
                <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <label htmlFor="role-base" className="text-xs font-medium text-slate-600">{t('roles.basedOn')}</label>
                  {role.is_system ? (
                    <span className="rounded-md bg-white px-2 py-1 text-xs font-medium text-slate-700 ring-1 ring-slate-200">
                      {baseLabel(bases, role.base_role)}
                    </span>
                  ) : (
                    <Select
                      id="role-base"
                      value={role.base_role || 'employee'}
                      onChange={(e) => setBase(selectedIdx, e.target.value)}
                      options={bases.map((b) => ({ value: b.slug, label: b.label }))}
                      className="w-44"
                    />
                  )}
                  <span className="text-xs text-slate-400">{baseDescription(bases, role.base_role)} {t('roles.matrixNote')}</span>
                </div>
              )}

              <div className="overflow-auto rounded-xl border border-slate-200" style={{ maxHeight: '60vh' }}>
                <table className="w-full border-separate border-spacing-0 text-sm">
                  <thead>
                    <tr>
                      <th className="sticky start-0 top-0 z-30 min-w-[140px] border-b border-slate-200 bg-slate-50 px-2 py-2.5 text-start text-xs font-semibold uppercase tracking-wide text-slate-500 sm:min-w-[200px] sm:px-4">{t('roles.page')}</th>
                      {ACTION_COLS.map((a) => (
                        <th key={a.key} className="sticky top-0 z-20 w-16 border-b border-s border-slate-200 bg-slate-50 px-1 py-2.5 text-center text-xs font-semibold uppercase tracking-wide text-slate-500 sm:w-24 sm:px-2">{t(`roles.action.${a.key}`)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {catalog.map((group) => {
                      const gState = stateOf(groupKeys(group));
                      return (
                        <FragmentGroup key={group.key}>
                          <tr className="bg-slate-50/70">
                            <td className="sticky start-0 z-10 border-b border-slate-100 bg-slate-50/70 px-2 py-2 sm:px-4">
                              {/* Checkbox + label are siblings (not button-in-button) so
                                  the select-all click reaches its own onChange. */}
                              <div className="flex items-center gap-2">
                                <Checkbox
                                  checked={role.is_owner ? true : gState === 'all'}
                                  indeterminate={!role.is_owner && gState === 'some'}
                                  disabled={role.is_owner}
                                  onChange={() => toggleGroupAll(group)}
                                  className={role.is_owner ? 'opacity-60' : ''}
                                  aria-label={t('roles.allGroup', { group: group.label })}
                                />
                                <button
                                  type="button"
                                  onClick={() => toggleGroupAll(group)}
                                  disabled={role.is_owner}
                                  className="text-xs font-bold uppercase tracking-wide text-slate-600 disabled:cursor-default"
                                >
                                  {group.label}
                                </button>
                              </div>
                            </td>
                            {ACTION_COLS.map((a) => {
                              const keys = group.items.filter((it) => usable(it, a.key)).map((it) => permKey(it.key, a.key));
                              const st = stateOf(keys);
                              return (
                                <td key={a.key} className="border-b border-s border-slate-100 px-2 py-2 text-center">
                                  {keys.length === 0 ? null : (
                                    <div className="flex justify-center">
                                      <Checkbox
                                        checked={role.is_owner ? true : st === 'all'}
                                        indeterminate={!role.is_owner && st === 'some'}
                                        disabled={role.is_owner}
                                        onChange={() => toggleGroupAction(group, a.key)}
                                        className={role.is_owner ? 'opacity-60' : ''}
                                        aria-label={t('roles.actionAllGroup', { action: t(`roles.action.${a.key}`), group: group.label })}
                                      />
                                    </div>
                                  )}
                                </td>
                              );
                            })}
                          </tr>

                          {group.items.map((item) => {
                            const rowLocked = !item.actions.some((a) => reachable(item, a.key));
                            return (
                            <tr key={item.key} className="group/row hover:bg-slate-50">
                              <td className={`sticky start-0 z-10 border-b border-slate-100 bg-white py-2 ps-7 pe-2 group-hover/row:bg-slate-50 sm:ps-9 sm:pe-4 ${rowLocked ? 'text-slate-400' : 'text-slate-700'}`}>
                                {item.label}
                                {rowLocked && (
                                  <Tooltip title={t('roles.notAvailable')} description={`${t('roles.notAvailableDescription', { base: baseLabel(bases, role.base_role), item: item.label })}${role.is_system ? '' : t('roles.baseOnAdminHint')}`}>
                                    <span className="ms-2 rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-slate-400">{t('roles.notAvailable')}</span>
                                  </Tooltip>
                                )}
                              </td>
                              {ACTION_COLS.map((a) => {
                                const ok = supports(item, a.key);
                                const locked = ok && !reachable(item, a.key);
                                return (
                                  <td key={a.key} className="border-b border-s border-slate-100 px-2 py-2 text-center group-hover/row:bg-slate-50">
                                    {locked ? (
                                      <span
                                        className="inline-flex justify-center text-slate-300"
                                        title={t('roles.notAvailableToBase', { base: baseLabel(bases, role.base_role) })}
                                        aria-label={t('roles.cellNotAvailable', { item: item.label, action: t(`roles.action.${a.key}`) })}
                                      >
                                        <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
                                          <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 0h10.5a2.25 2.25 0 0 1 2.25 2.25v6a2.25 2.25 0 0 1-2.25 2.25H6.75a2.25 2.25 0 0 1-2.25-2.25v-6a2.25 2.25 0 0 1 2.25-2.25Z" />
                                        </svg>
                                      </span>
                                    ) : ok ? (
                                      <div className="flex justify-center">
                                        <Checkbox
                                          checked={role.is_owner ? true : !!role.permissions[permKey(item.key, a.key)]}
                                          disabled={role.is_owner}
                                          onChange={() => toggleCell(item, a.key)}
                                          className={role.is_owner ? 'opacity-60' : ''}
                                          aria-label={t('roles.cellLabel', { item: item.label, action: t(`roles.action.${a.key}`) })}
                                        />
                                      </div>
                                    ) : (
                                      <span className="text-slate-200">—</span>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                            );
                          })}
                        </FragmentGroup>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>

      <p className="mt-4 text-xs text-slate-400">{t('roles.footerNote')}</p>
    </Card>
  );
}

function FragmentGroup({ children }) {
  return <>{children}</>;
}
