import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Badge, Button, Card, Checkbox, LoadingState, SortableList } from '../../components';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import Tooltip from '../../components/ui/Tooltip';
import { invalidateFieldDefinitions } from '../../components/custom-fields/useFieldDefinitions';
import { FIELD_TYPE_META } from '../../components/custom-fields/fieldTypeRegistry';
import { visibleModules } from '../../components/custom-fields/entityRegistry';
import fieldDefinitionService from '../../services/fieldDefinitionService';
import useAuth from '../../hooks/useAuth';
import { useToast } from '../../components/ui/Toast';
import { getErrorMessage } from '../../utils/apiError';
import { useTranslation } from 'react-i18next';
import { created, updated, deleted } from '../../constants/messages';
import { useRegisterSettingsSave } from './settingsSaveContext';
import FieldDefinitionFormModal from './FieldDefinitionFormModal';


/** Draft entry for one definition: only the keys the panel edits inline. */
const draftEntryFrom = (def) => ({
  is_required: !!def.is_required,
  is_visible: !!def.is_visible,
  sort_order: def.sort_order,
});

/** id → {is_required, is_visible, sort_order}, seeded from a server snapshot. */
const seedDraft = (list) => {
  const draft = {};
  list.forEach((def) => {
    draft[def.id] = draftEntryFrom(def);
  });
  return draft;
};

/** Ids ordered by the given sort_order source (snapshot or draft), ties by id. */
const orderIds = (list, orderOf) =>
  [...list]
    .sort((a, b) => (orderOf(a) - orderOf(b)) || (a.id - b.id))
    .map((d) => d.id);

/**
 * Re-apply the patches whose save calls failed onto a freshly-seeded draft so
 * they stay dirty (and retryable) instead of silently disappearing.
 */
const reapplyFailed = (seed, failedJobs) => {
  const next = { ...seed };
  failedJobs.forEach((job) => {
    if (job.kind === 'update') {
      if (next[job.id]) next[job.id] = { ...next[job.id], ...job.patch };
    } else if (job.kind === 'order') {
      job.ids.forEach((id, index) => {
        if (next[id]) next[id] = { ...next[id], sort_order: index + 1 };
      });
    }
  });
  return next;
};

export default function CustomFieldsTab() {
  const { t } = useTranslation('settings');
  const [searchParams, setSearchParams] = useSearchParams();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const { user } = useAuth();
  const toast = useToast();
  const isSuperAdmin = user?.role?.slug === 'super-admin';

  // Record types grouped by module (CRM / Work / Calendar / HR / Finance / System),
  // filtered to what this user may manage. Single source of truth: entityRegistry.
  const modules = useMemo(() => visibleModules({ isSuperAdmin }), [isSuperAdmin]);
  const entityKeys = useMemo(
    () => modules.flatMap((m) => m.entities.map((e) => e.key)),
    [modules]
  );

  const [activeEntity, setActiveEntity] = useState(() => {
    const urlEntity = searchParams.get('entity');
    return entityKeys.includes(urlEntity) ? urlEntity : 'contact';
  });

  useEffect(() => {
    if (!entityKeys.includes(activeEntity)) {
      setActiveEntity('contact');
    }
  }, [entityKeys, activeEntity]);

  // `definitions` is the server snapshot; `draft` holds the inline edits
  // (Required / Visible / order). Nothing is written until Save.
  const [definitions, setDefinitions] = useState([]);
  const [draft, setDraft] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  // Inline-only: the "couldn't load fields" notice. Action failures (save /
  // delete) go through the global toast.
  const [loadError, setLoadError] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState('');

  // Reload the snapshot and reseed the draft. `retain(seed)` lets a partial
  // save keep its failed patches dirty on top of the fresh server truth.
  const load = useCallback(async (entity, retain) => {
    try {
      setLoading(true);
      setLoadError(null);
      const res = await fieldDefinitionService.getAll(entity);
      const list = res.data || [];
      setDefinitions(list);
      const seed = seedDraft(list);
      setDraft(retain ? retain(seed) : seed);
    } catch (err) {
      setLoadError(getErrorMessage(err, { action: 'load', entity: 'fields' }));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(activeEntity);
    setSearch('');
  }, [activeEntity, load]);

  /* ---- Diff: snapshot vs draft ---- */
  const changes = useMemo(() => {
    const updates = [];
    definitions.forEach((def) => {
      const d = draft[def.id];
      if (!d) return;
      const patch = {};
      if (!!def.is_required !== !!d.is_required) patch.is_required = !!d.is_required;
      if (!!def.is_visible !== !!d.is_visible) patch.is_visible = !!d.is_visible;
      if (Object.keys(patch).length) updates.push({ id: def.id, label: def.label, patch });
    });
    const snapshotOrder = orderIds(definitions, (def) => def.sort_order ?? 0);
    const draftOrder = orderIds(definitions, (def) => draft[def.id]?.sort_order ?? def.sort_order ?? 0);
    const orderChanged = snapshotOrder.join(',') !== draftOrder.join(',');
    const count = updates.reduce((n, u) => n + Object.keys(u.patch).length, 0) + (orderChanged ? 1 : 0);
    return { updates, orderChanged, orderIds: draftOrder, count, isDirty: count > 0 };
  }, [definitions, draft]);
  const { isDirty, count } = changes;

  // Latest dirtiness / snapshot for async guards (URL effect, confirm callbacks),
  // which may resolve after a re-render.
  const dirtyRef = useRef(false);
  dirtyRef.current = isDirty;
  const definitionsRef = useRef(definitions);
  definitionsRef.current = definitions;

  const activeLabel = activeEntity ? t(`entities.${activeEntity}`) : t('customFields.recordFallback');

  /* ---- Draft mutations (no API calls) ---- */
  const discard = useCallback(() => {
    setDraft(seedDraft(definitionsRef.current));
  }, []);

  const handleToggle = (id, field, value) => {
    setDraft((prev) => ({ ...prev, [id]: { ...(prev[id] || {}), [field]: !!value } }));
  };

  const handleReorder = (nextIds) => {
    setDraft((prev) => {
      const next = { ...prev };
      nextIds.forEach((id, index) => {
        next[id] = { ...(next[id] || {}), sort_order: index + 1 };
      });
      return next;
    });
  };

  /* ---- Save ---- */
  const save = useCallback(async () => {
    if (saving) return false;
    const { updates, orderChanged, orderIds: ids, count: total } = changes;
    if (total === 0) return true;

    // "Make required" is confirmed once at Save time, for every field it applies to.
    const becomingRequired = updates.filter((u) => u.patch.is_required === true).map((u) => u.label);
    if (becomingRequired.length) {
      const ok = await confirm({
        title: t('customFields.makeRequiredTitle'),
        message: t(becomingRequired.length === 1 ? 'customFields.becomeRequiredOne' : 'customFields.becomeRequiredOther', { fields: becomingRequired.join(', '), entity: activeLabel }),
        confirmLabel: t('saveChanges'),
        variant: 'info',
      });
      if (!ok) return false;
    }

    const jobs = updates.map((u) => ({
      kind: 'update',
      id: u.id,
      patch: u.patch,
      size: Object.keys(u.patch).length,
      run: () => fieldDefinitionService.update(u.id, u.patch),
    }));
    if (orderChanged) {
      jobs.push({
        kind: 'order',
        ids,
        size: 1,
        run: () => fieldDefinitionService.reorder(
          activeEntity,
          ids.map((id, index) => ({ id, sort_order: index + 1 }))
        ),
      });
    }

    setSaving(true);
    try {
      const results = await Promise.allSettled(jobs.map((job) => job.run()));
      const failed = jobs.filter((_, i) => results[i].status === 'rejected');
      const firstError = results.find((r) => r.status === 'rejected')?.reason;
      invalidateFieldDefinitions(activeEntity);

      if (failed.length === 0) {
        await load(activeEntity);
        toast.success(updated(t('customFields.fieldsEntity')));
        return true;
      }

      // Partial failure: take the server truth, then keep only the failed
      // patches dirty so the admin can retry them.
      await load(activeEntity, (seed) => reapplyFailed(seed, failed));
      const failedCount = failed.reduce((n, job) => n + job.size, 0);
      toast.error(
        t('customFields.partialSaveError', { failed: failedCount, total, error: getErrorMessage(firstError, { action: 'save', entity: 'fields' }) })
      );
      return false;
    } finally {
      setSaving(false);
    }
  }, [saving, changes, confirm, activeLabel, activeEntity, load, toast]);

  useRegisterSettingsSave(save, {
    saving,
    label: isDirty ? t('customFields.saveWithCount', { count }) : t('saveChanges'),
    dirty: isDirty,
    onDiscard: discard,
  });

  /* ---- Guards ---- */
  const confirmDiscard = useCallback(
    () =>
      confirm({
        title: t('customFields.discardTitle'),
        message: t('customFields.discardMessage', { changes: t('customFields.unsavedChanges', { count }), entity: activeLabel }),
        confirmLabel: t('customFields.discard'),
        variant: 'danger',
        requireText: false,
      }),
    [confirm, count, activeLabel]
  );

  // Left-rail switch: while dirty, ask before leaving the record type.
  const requestEntityChange = async (key) => {
    if (key === activeEntity) return;
    if (dirtyRef.current) {
      const ok = await confirmDiscard();
      if (!ok) return;
      discard();
    }
    setActiveEntity(key);
  };

  // ?entity= URL change (deep link / back-forward): same guard; declining
  // reverts the URL to the record type still on screen.
  useEffect(() => {
    const urlEntity = searchParams.get('entity');
    if (!urlEntity || !entityKeys.includes(urlEntity) || urlEntity === activeEntity) return undefined;
    let cancelled = false;
    (async () => {
      if (dirtyRef.current) {
        const ok = await confirmDiscard();
        if (cancelled) return;
        if (!ok) {
          const next = new URLSearchParams(searchParams);
          next.set('entity', activeEntity);
          setSearchParams(next, { replace: true });
          return;
        }
        discard();
      }
      setActiveEntity(urlEntity);
    })();
    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Browser navigation / tab close while dirty.
  useEffect(() => {
    if (!isDirty) return undefined;
    const handler = (event) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [isDirty]);

  // Add / Edit / Delete reload the list, so a dirty draft must be saved or
  // discarded first. Resolves true when it's safe to proceed.
  const ensureCleanDraft = async () => {
    if (!dirtyRef.current) return true;
    const saveFirst = await confirm({
      title: t('customFields.saveFirstTitle'),
      message: t('customFields.saveFirstMessage', { changes: t('customFields.unsavedChanges', { count }), entity: activeLabel }),
      confirmLabel: t('customFields.saveAndContinue'),
      cancelLabel: t('customFields.notNow'),
      variant: 'info',
    });
    if (saveFirst) return save();
    const discardOk = await confirmDiscard();
    if (!discardOk) return false;
    discard();
    return true;
  };

  /* ---- Modal-driven CRUD (immediate) ---- */
  const openCreate = async () => {
    if (!(await ensureCleanDraft())) return;
    setEditing(null);
    setModalOpen(true);
  };

  const openEdit = async (def) => {
    if (!(await ensureCleanDraft())) return;
    setEditing(def);
    setModalOpen(true);
  };

  const handleCreateOrUpdate = async (payload) => {
    if (editing) {
      await fieldDefinitionService.update(editing.id, payload);
      toast.success(updated(t('customFields.fieldEntity')));
    } else {
      await fieldDefinitionService.create(payload);
      toast.success(created(t('customFields.fieldEntity')));
    }
    invalidateFieldDefinitions(activeEntity);
    await load(activeEntity);
  };

  const handleDelete = async (def) => {
    if (!(await ensureCleanDraft())) return;
    const ok = await confirm({
      title: t('customFields.deleteField'),
      message: t('deleteConfirmMessage', { name: def.label }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await fieldDefinitionService.remove(def.id);
      toast.success(deleted(t('customFields.fieldEntity')));
      invalidateFieldDefinitions(activeEntity);
      await load(activeEntity);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'field' }));
    }
  };

  /* ---- View model: snapshot merged with the draft, in draft order ---- */
  const sorted = useMemo(
    () =>
      definitions
        .map((def) => ({ ...def, ...(draft[def.id] || {}) }))
        .sort((a, b) => ((a.sort_order ?? 0) - (b.sort_order ?? 0)) || (a.id - b.id)),
    [definitions, draft]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return sorted;
    return sorted.filter(
      (d) =>
        (d.label || '').toLowerCase().includes(q) ||
        (d.field_key || '').toLowerCase().includes(q) ||
        (d.group_name || '').toLowerCase().includes(q)
    );
  }, [sorted, search]);

  const renderRow = (def) => (
    <div className="flex flex-wrap items-center gap-2 px-4 py-3 sm:gap-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          {def.is_system && (
            <svg className="h-3.5 w-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-label={t('customFields.builtInField')}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z" />
            </svg>
          )}
          <span className="truncate text-sm font-medium text-slate-900">{def.label}</span>
          {def.essential && <Badge color="yellow" size="sm">{t('customFields.required')}</Badge>}
        </div>
        <div className="mt-1 flex items-center gap-2">
          <Badge color="gray" size="sm">
            {FIELD_TYPE_META[def.field_type]?.labelKey ? t(FIELD_TYPE_META[def.field_type].labelKey) : (FIELD_TYPE_META[def.field_type]?.label || def.field_type)}
          </Badge>
          {def.group_name && (
            <Badge color="blue" size="sm">
              {def.group_name}
            </Badge>
          )}
        </div>
      </div>

      <label title={t('customFields.required')} className="flex items-center gap-1.5 text-xs text-slate-600">
        <Checkbox
          checked={!!def.is_required}
          disabled={def.essential}
          onChange={(e) => handleToggle(def.id, 'is_required', e.target.checked)}
        />
        <span className="hidden sm:inline">{t('customFields.required')}</span>
      </label>
      <label title={t('customFields.visible')} className="flex items-center gap-1.5 text-xs text-slate-600">
        <Checkbox
          checked={!!def.is_visible}
          disabled={def.essential}
          onChange={(e) => handleToggle(def.id, 'is_visible', e.target.checked)}
        />
        <span className="hidden sm:inline">{t('customFields.visible')}</span>
      </label>

      <Tooltip title={t('customFields.editFieldTitle')} description={t('customFields.editFieldDescription')}>
      <button
        type="button"
        onClick={() => openEdit(def)}
        className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        aria-label={t('customFields.editField')}
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L6.832 19.82a4.5 4.5 0 0 1-1.897 1.13l-2.685.8.8-2.685a4.5 4.5 0 0 1 1.13-1.897L16.863 4.487Z" />
        </svg>
      </button>
      </Tooltip>
      {!def.is_system && (
        <Tooltip title={t('customFields.deleteFieldTitle')} description={t('customFields.deleteFieldDescription')}>
        <button
          type="button"
          onClick={() => handleDelete(def)}
          className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
          aria-label={t('customFields.deleteField')}
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79" />
          </svg>
        </button>
        </Tooltip>
      )}
    </div>
  );

  return (
    // No overflow-hidden here: it would turn the Card into the sticky
    // containing block and pin the unsaved-changes bar to the Card instead of
    // the page scroller.
    <Card className="w-full p-0">
      <ConfirmDialogEl />
      <div className="flex min-h-[28rem] flex-col md:flex-row">
        {/* Left rail — record types grouped by module */}
        <aside className="shrink-0 border-b border-slate-100 md:w-48 md:border-b-0 md:border-e xl:w-52">
          <nav className="max-h-56 overflow-y-auto p-2 md:max-h-[70vh]">
            {modules.map((module) => (
              <div key={module.group} className="mb-2 last:mb-0">
                <p className="px-2 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  {t(module.groupKey)}
                </p>
                {module.entities.map((entity) => (
                  <button
                    key={entity.key}
                    type="button"
                    onClick={() => requestEntityChange(entity.key)}
                    className={`mb-px block w-full rounded-md px-2 py-1.5 text-start text-[13px] font-medium transition-colors ${
                      activeEntity === entity.key
                        ? 'bg-primary-50 text-primary-700'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {t(entity.labelKey)}
                  </button>
                ))}
              </div>
            ))}
          </nav>
        </aside>

        {/* Right pane — fields for the active record type */}
        <div className="min-w-0 flex-1 p-3 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-slate-900">{activeLabel}</h3>
              <p className="text-xs text-slate-400">{t('customFields.caption')}</p>
            </div>
            <Button size="sm" onClick={openCreate}>
              {t('customFields.addField')}
            </Button>
          </div>

          {/* Search */}
          <div className="relative mb-4">
            <svg className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z" />
            </svg>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label={t('customFields.searchFields', { entity: activeLabel })}
              placeholder={t('customFields.searchFieldsPlaceholder', { entity: activeLabel })}
              className="w-full rounded-lg border border-slate-300 py-2 ps-9 pe-3 text-sm text-slate-900 focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
            />
          </div>

          {loadError && <div className="mb-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{loadError}</div>}

          {loading && definitions.length === 0 ? (
            <LoadingState message={t('fields.loading')} />
          ) : sorted.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">{t('customFields.empty')}</p>
          ) : filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">{t('customFields.noMatch', { search })}</p>
          ) : search.trim() ? (
            // While searching, reorder is disabled (it would only see the subset).
            <div className="divide-y divide-slate-100 rounded-lg border border-slate-100">
              {filtered.map((def) => (
                <div key={def.id}>{renderRow(def)}</div>
              ))}
            </div>
          ) : (
            <SortableList items={sorted} onReorder={handleReorder} renderItem={renderRow} />
          )}

          {/* Sticky unsaved-changes bar: stays visible while scrolling a long list. */}
          {isDirty && (
            <div className="sticky bottom-0 z-10 -mx-3 mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white/95 px-3 py-2 backdrop-blur sm:-mx-4 sm:px-4">
              <span className="text-xs font-medium text-slate-600">{t('customFields.unsavedChanges', { count })}</span>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="secondary" onClick={discard} disabled={saving}>
                  {t('common:actions.cancel')}
                </Button>
                <Button size="sm" onClick={save} disabled={saving}>
                  {saving ? t('common:actions.loading') : t('customFields.saveWithCount', { count })}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      <FieldDefinitionFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        entityType={activeEntity}
        initial={editing}
        onSubmit={handleCreateOrUpdate}
      />
    </Card>
  );
}
