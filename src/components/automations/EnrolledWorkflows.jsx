import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useLocation } from 'react-router-dom';
import automationService from '../../services/automationService';
import { Modal, Button, LoadingState } from '../../components';
import { useConfirm } from '../ui/ConfirmDialog';
import Tooltip from '../ui/Tooltip';
import { formatDateTime } from '../../utils/formatters';
import useAuth from '../../hooks/useAuth';
import { ROLE_GROUPS } from '../../config/navigation/roleGroups';

// entityType (singular slug) → automation scope used to find matching workflows (catalog module names).
const SCOPE_FOR = { contact: 'contacts', lead: 'leads', deal: 'deals', company: 'companies', ticket: 'tickets', project: 'projects', task: 'tasks', employee: 'hr' };

const STATUS_TONES = {
  active: 'bg-amber-50 text-amber-700',
  completed: 'bg-emerald-50 text-emerald-700',
  cancelled: 'bg-slate-100 text-slate-500',
  failed: 'bg-rose-50 text-rose-700',
};

/**
 * The workflows a record is enrolled in (current step + status), with an "Add a Workflow"
 * dialog that lets you enroll an existing workflow OR (org-admins) create a new one — from
 * scratch or a record-relevant template — which opens the visual builder pre-scoped to this
 * record and auto-enrolls + returns here on save. Drop into a detail-page Overview/tab.
 */
export default function EnrolledWorkflows({ entityType, entityId, returnTo }) {
  const { t } = useTranslation('automations');
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const canBuild = ROLE_GROUPS.ORG_ADMIN.includes(user?.role?.slug || user?.role);

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [available, setAvailable] = useState([]);
  const [availLoading, setAvailLoading] = useState(false);
  const [templates, setTemplates] = useState([]);
  const [enrollingId, setEnrollingId] = useState(null);
  const [confirm, ConfirmDialogEl] = useConfirm();

  const fetchItems = useCallback(async () => {
    if (!entityId) return;
    setLoading(true);
    setError('');
    try {
      const res = await automationService.getEnrollments(entityType, entityId);
      setItems(res.data || []);
    } catch (e) {
      setError(e?.data?.message || e?.message || t('enrolled.loadFailed'));
    } finally {
      setLoading(false);
    }
  }, [entityType, entityId]);

  useEffect(() => { fetchItems(); }, [fetchItems]);

  const openEnroll = async () => {
    setEnrollOpen(true);
    setAvailLoading(true);
    try {
      const res = await automationService.getAll({ scope: SCOPE_FOR[entityType], status: 'active', per_page: 100 });
      setAvailable((res.data?.items || []).filter((a) => a.is_workflow));
    } catch (_) {
      setAvailable([]);
    } finally {
      setAvailLoading(false);
    }
    // Templates power the "create new" section — only the builder-capable see it.
    if (canBuild) {
      automationService.getTemplates()
        .then((r) => setTemplates((r.data || []).filter((t) => t.scope === SCOPE_FOR[entityType])))
        .catch(() => setTemplates([]));
    }
  };

  const doEnroll = async (id) => {
    if (!id) return;
    setEnrollingId(id);
    setError('');
    try {
      await automationService.enroll(id, { enrollable_type: entityType, enrollable_id: entityId });
      setEnrollOpen(false);
      await fetchItems();
    } catch (e) {
      setError(e?.data?.message || e?.message || t('enrolled.enrollFailed'));
    } finally {
      setEnrollingId(null);
    }
  };

  // Open the SAME visual builder as "Add New" / templates, pre-scoped to this record and
  // told to enroll this record + return here once saved. (Builder is the single editor.)
  const launchBuilder = (template) => {
    const state = {
      enrollAfter: { type: entityType, id: entityId },
      returnTo: returnTo || `${location.pathname}${location.search}`,
    };
    if (template) state.template = template;
    else state.initialScope = SCOPE_FOR[entityType];
    navigate('/automation/new', { state });
  };

  const unenroll = async (it) => {
    const ok = await confirm({
      title: t('enrolled.removeTitle'),
      message: t('enrolled.removeMessage', { name: it.automation?.name || t('enrolled.workflowFallback') }),
      confirmLabel: t('enrolled.removeLabel'), variant: 'danger',
      // Not a deletion (the record itself is untouched) — no typed-DELETE gate, matching
      // the same Remove action on the automation detail's Enrollments tab.
      requireText: false,
    });
    if (!ok) return;
    setBusyId(it.id);
    try {
      await automationService.unenroll(it.automation_id, { enrollable_type: entityType, enrollable_id: entityId });
      await fetchItems();
    } catch (e) {
      setError(e?.data?.message || e?.message || t('enrolled.actionFailed'));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{t('enrolled.title')}</h3>
          <p className="mt-0.5 text-xs text-slate-500">{items.length ? t('enrolled.count', { count: items.length }) : t('enrolled.automated')}</p>
        </div>
        <button
          type="button"
          onClick={openEnroll}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-primary-700"
        >
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}><path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m-7-7h14" /></svg>
          {t('enrolled.addWorkflow')}
        </button>
      </div>

      <div className="p-4">
        {error ? <p className="mb-2 text-xs text-rose-600">{error}</p> : null}
        {loading ? (
          <LoadingState message={t('enrolled.loading')} className="py-8" spinnerClassName="h-8 w-8" />
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-10 text-center">
            <svg className="mb-2 h-6 w-6 text-slate-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}><path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
            <p className="text-xs text-slate-400">{t('enrolled.notEnrolled')}</p>
            <button type="button" onClick={openEnroll} className="mt-2 text-xs font-semibold text-primary-600 hover:text-primary-700">{t('enrolled.addAWorkflow')}</button>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map((it) => (
              <li key={it.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">{it.automation?.name || t('enrolled.workflowFallback')}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {it.current_step}
                    {it.status === 'active' && it.resume_at ? ` · ${t('enrolled.resumes', { date: formatDateTime(it.resume_at) })}` : ''}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${STATUS_TONES[it.status] || STATUS_TONES.active}`}>{it.status}</span>
                  {it.status === 'active' ? (
                    <Tooltip title={t('enrolled.removeTooltip')}>
                      <button
                        type="button"
                        onClick={() => unenroll(it)}
                        disabled={busyId === it.id}
                        className="text-slate-300 transition-colors hover:text-rose-500 disabled:opacity-50"
                      >
                        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                      </button>
                    </Tooltip>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal isOpen={enrollOpen} onClose={() => setEnrollOpen(false)} title={t('enrolled.modalTitle')}>
        <div className="space-y-5">
          {/* Enroll in an existing workflow */}
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{t('enrolled.existingHeading')}</p>
            {availLoading ? (
              <LoadingState message={t('enrolled.loading')} className="py-6" spinnerClassName="h-6 w-6" />
            ) : available.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-500">{t('enrolled.noActive')}</p>
            ) : (
              <ul className="space-y-1.5">
                {available.map((a) => (
                  <li key={a.id}>
                    <button
                      type="button"
                      onClick={() => doEnroll(a.id)}
                      disabled={!!enrollingId}
                      className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-start transition-colors hover:border-primary-400 hover:bg-primary-50 disabled:opacity-60"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-slate-800">{a.name}</span>
                        {a.description ? <span className="mt-0.5 block truncate text-xs text-slate-500">{a.description}</span> : null}
                      </span>
                      <span className="shrink-0 text-xs font-semibold text-primary-600">{enrollingId === a.id ? t('enrolled.enrolling') : t('enrolled.enroll')}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Create a new workflow (org-admins only) */}
          {canBuild && (
            <div className="border-t border-slate-100 pt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">{t('enrolled.createHeading')}</p>
              <button
                type="button"
                onClick={() => launchBuilder()}
                className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-start transition-colors hover:border-primary-400 hover:bg-primary-50"
              >
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
                  <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" /></svg>
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-slate-800">{t('enrolled.startFromScratch')}</span>
                  <span className="block text-xs text-slate-500">{t('enrolled.startBody')}</span>
                </span>
              </button>

              {templates.length > 0 && (
                <div className="mt-2 space-y-1.5">
                  {templates.map((template) => (
                    <button
                      key={template.id}
                      type="button"
                      onClick={() => launchBuilder(template)}
                      className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-start transition-colors hover:border-primary-400 hover:bg-primary-50"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                        <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}><path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-slate-800">{template.name}</span>
                        {template.description ? <span className="block truncate text-xs text-slate-500">{template.description}</span> : null}
                      </span>
                      <span className="ms-auto shrink-0 text-xs font-semibold text-primary-600">{t('enrolled.use')}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="mt-2 text-end">
                <button type="button" onClick={() => navigate('/automation/templates')} className="text-xs font-medium text-primary-600 hover:text-primary-700">{t('enrolled.browseAll')}</button>
              </div>
            </div>
          )}

          <div className="flex justify-end border-t border-slate-100 pt-3">
            <Button variant="secondary" onClick={() => setEnrollOpen(false)}>{t('common:actions.close')}</Button>
          </div>
        </div>
      </Modal>
      <ConfirmDialogEl />
    </div>
  );
}
