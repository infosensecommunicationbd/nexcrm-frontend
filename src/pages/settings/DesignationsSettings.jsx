import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { Button, Input, Select, Modal, Card, LoadingState } from '../../components';
import Tooltip from '../../components/ui/Tooltip';
import { formatDate } from '../../utils/formatters';
import hrService from '../../services/hrService';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { getErrorMessage, getFieldErrors } from '../../utils/apiError';
import { created, updated, deleted } from '../../constants/messages';
import HrDefaultsModeBar, { DefaultBadge } from './HrDefaultsModeBar';

/**
 * Designations management, embedded in the Settings page (moved out of the HR
 * sidebar). Mirrors DepartmentsSettings — lightweight table + right-drawer
 * modal — reusing hrService's designation CRUD.
 */
const EMPTY = { name: '', parent_id: '' };

export default function DesignationsSettings() {
  const { t } = useTranslation('settings');
  const [items, setItems] = useState([]);
  const [mode, setMode] = useState(null);
  const [loading, setLoading] = useState(true);
  // Inline-only: the page-level "couldn't load designations" notice. Action
  // feedback (create / update / delete) goes through the global toast.
  const [loadError, setLoadError] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [formErr, setFormErr] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const toast = useToast();

  const fetchItems = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const [list, modeRes] = await Promise.all([
        hrService.getDesignations({ per_page: 100 }),
        // Defaults-mode is decorative (banner + badges) — a failure (e.g. no
        // org context) must not blank the whole list.
        hrService.getDefaultsMode().catch(() => null),
      ]);
      setItems(list.data?.items || []);
      setMode(modeRes?.data?.designations || null);
    } catch (err) {
      setLoadError(getErrorMessage(err, { action: 'load', entity: 'designations' }));
    } finally {
      setLoading(false);
    }
  }, []);

  const locked = (row) => Boolean(mode?.use_defaults && row.is_system);

  useEffect(() => { fetchItems(); }, [fetchItems]);

  const openCreate = () => { setEditing(null); setForm(EMPTY); setFormErr(null); setModalOpen(true); };
  const openEdit = (row) => { setEditing(row); setForm({ name: row.name, parent_id: row.parent_id || '' }); setFormErr(null); setModalOpen(true); };

  // Arrived via Quick Add (+ → Designation) → open the create drawer, then strip
  // the ?action=create flag (keeping ?tab=) so a refresh/back-nav won't reopen it.
  // Gate on tab=designations so a sibling settings tab (e.g. Departments) that's
  // still mounted during the switch doesn't consume the flag first.
  useEffect(() => {
    if (searchParams.get('tab') === 'designations' && searchParams.get('action') === 'create') {
      openCreate();
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const handleSave = async () => {
    if (!form.name.trim()) { setFormErr(t('nameRequired')); return; }
    setSaving(true);
    try {
      const payload = { name: form.name.trim(), parent_id: form.parent_id || null };
      if (editing) { await hrService.updateDesignation(editing.id, payload); toast.success(updated(t('designations.entity'))); }
      else { await hrService.createDesignation(payload); toast.success(created(t('designations.entity'))); }
      setModalOpen(false);
      fetchItems();
    } catch (err) {
      const fields = getFieldErrors(err);
      setFormErr(fields.name || getErrorMessage(err, { action: 'save', entity: 'designation' }));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row) => {
    if (!row) return;
    const ok = await confirm({
      title: t('designations.deleteTitle'),
      message: t('deleteConfirmMessage', { name: row.name }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    setDeletingId(row.id);
    try {
      await hrService.deleteDesignation(row.id);
      toast.success(deleted(t('designations.entity')));
      fetchItems();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'designation' }));
    } finally {
      setDeletingId(null);
    }
  };

  // A designation can't be its own parent, nor parented under any of its own
  // descendants (that would create a cycle). Build the excluded id set by
  // walking the parent_id tree down from the node being edited.
  const excludedParentIds = (() => {
    if (!editing?.id) return new Set();
    const excluded = new Set([editing.id]);
    let added = true;
    while (added) {
      added = false;
      for (const d of items) {
        if (!excluded.has(d.id) && d.parent_id && excluded.has(d.parent_id)) {
          excluded.add(d.id);
          added = true;
        }
      }
    }
    return excluded;
  })();

  const parentOptions = [
    { value: '', label: '--' },
    ...items.filter((d) => !excludedParentIds.has(d.id)).map((d) => ({ value: d.id, label: d.name })),
  ];

  return (
    <Card>
      {mode && (
        <HrDefaultsModeBar
          type="designations"
          useDefaults={mode.use_defaults}
          systemCount={mode.system_count}
          customCount={mode.custom_count}
          noun={t('designations.noun')}
          onChanged={fetchItems}
        />
      )}

      <div className="mb-4 flex items-center justify-end">
        <Tooltip title={t('designations.add')} description={t('designations.addDescription')}>
          <span className="inline-flex">
            <Button onClick={openCreate}>{t('designations.add')}</Button>
          </span>
        </Tooltip>
      </div>

      {loadError && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{loadError}</div>}

      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="min-w-full divide-y divide-slate-100">
          <thead className="bg-slate-50">
            <tr>
              {[t('columns.name'), t('designations.parent'), t('columns.employees'), t('columns.created')].map((h) => (
                <th key={h} className="px-4 py-2 text-start text-xs font-semibold uppercase tracking-wider text-slate-500">{h}</th>
              ))}
              <th className="w-24 px-4 py-2 text-end text-xs font-semibold uppercase tracking-wider text-slate-500">{t('columns.action')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-10"><LoadingState message={t('designations.loading')} className="py-8" spinnerClassName="h-8 w-8" /></td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">{t('designations.empty')}</td></tr>
            ) : items.map((row) => (
              <tr key={row.id} className="text-sm text-slate-700">
                <td className="px-4 py-3 font-medium text-slate-900">
                  <span className="inline-flex items-center">{row.name}{row.is_system && <DefaultBadge />}</span>
                </td>
                <td className="px-4 py-3">{row.parent?.name || '—'}</td>
                <td className="px-4 py-3">{row.employees_count ?? 0}</td>
                <td className="px-4 py-3">{formatDate(row.created_at)}</td>
                <td className="px-4 py-3 text-end">
                  {locked(row) ? (
                    <span className="text-xs text-slate-400">{t('managed')}</span>
                  ) : (
                    <div className="inline-flex items-center gap-1">
                      <Tooltip title={t('common:actions.edit')} description={t('designations.editDescription')}>
                        <button type="button" onClick={() => openEdit(row)} disabled={deletingId === row.id} className="rounded border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-50" aria-label={t('common:actions.edit')}>
                          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-5m-1.4-9.6a2 2 0 1 1 2.83 2.83L11.83 15.17 8 16l.83-3.83 9.77-9.77z" /></svg>
                        </button>
                      </Tooltip>
                      <Tooltip title={t('common:actions.delete')} description={t('designations.deleteDescription')}>
                        <button type="button" onClick={() => handleDelete(row)} disabled={deletingId === row.id} className="rounded border border-slate-200 p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-50" aria-label={t('common:actions.delete')}>
                          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M19 7l-.867 12.142A2 2 0 0 1 16.138 21H7.862a2 2 0 0 1-1.995-1.858L5 7m5 4v6m4-6v6M1 7h22M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" /></svg>
                        </button>
                      </Tooltip>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create / Edit */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t('designations.editTitle') : t('designations.addTitle')}
        placement="right"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? t('common:actions.saving') : (editing ? t('saveChanges') : t('designations.add'))}</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Input
            label={t('columns.name')}
            required
            id="desig-name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            error={formErr}
            placeholder={t('designations.namePlaceholder')}
          />
          <Select
            label={t('designations.parent')}
            id="desig-parent"
            value={form.parent_id}
            onChange={(e) => setForm({ ...form, parent_id: e.target.value })}
            options={parentOptions}
          />
        </div>
      </Modal>

      <ConfirmDialogEl />
    </Card>
  );
}
