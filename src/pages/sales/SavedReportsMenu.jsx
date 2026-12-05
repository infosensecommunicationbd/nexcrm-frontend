import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Modal, Input } from '../../components';
import { useToast } from '../../components/ui/Toast';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import FloatingPopover from '../../components/ui/FloatingPopover';
import savedViewService from '../../services/savedViewService';
import { getErrorMessage } from '../../utils/apiError';
import { deleted } from '../../constants/messages';
import { useTranslation } from 'react-i18next';

// Saved sales reports reuse the generic SavedView store: resource
// 'sales-reports', view_type 'report', and the report's window stashed in
// `filters: { period }`. That gives us org-scoped, cross-device persistence and
// full CRUD for free (no new backend, no localStorage cap).
const RESOURCE = 'sales-reports';

function TrashIcon() {
  return (
    <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="m14.74 9-.346 9m-4.788 0L9.26 9m9.968-3.21c.342.052.682.107 1.022.166m-1.022-.165L18.16 19.673a2.25 2.25 0 0 1-2.244 2.077H8.084a2.25 2.25 0 0 1-2.244-2.077L4.772 5.79m14.456 0a48.108 48.108 0 0 0-3.478-.397m-12 .562c.34-.059.68-.114 1.022-.165m0 0a48.11 48.11 0 0 1 3.478-.397m7.5 0v-.916c0-1.18-.91-2.164-2.09-2.201a51.964 51.964 0 0 0-3.32 0c-1.18.037-2.09 1.022-2.09 2.201v.916m7.5 0a48.667 48.667 0 0 0-7.5 0" />
    </svg>
  );
}

// Pull the stored period back out of a saved view's free-form filters payload,
// guarding against legacy / malformed rows so a bad value can never crash apply.
function extractPeriod(view) {
  const p = view?.filters?.period;
  if (!p || typeof p !== 'object') return null;
  if (!p.from || !p.to) return null;
  return p;
}

/**
 * "Saved" reports dropdown for the Sales Reporting page. Lists the current
 * user's saved report windows, applies one on click (via onApply(period)), lets
 * them save the current view (period) under a name, and delete saved entries.
 */
export default function SavedReportsMenu({ currentPeriod, onApply }) {
  const { t } = useTranslation('sales');
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();

  const [open, setOpen] = useState(false);
  const [views, setViews] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const [saveOpen, setSaveOpen] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);

  const buttonRef = useRef(null);

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const res = await savedViewService.list(RESOURCE);
      setViews(Array.isArray(res?.data) ? res.data : []);
      setLoaded(true);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'load', entity: 'saved reports' }));
    } finally {
      setLoading(false);
    }
  }, [toast]);

  // Lazily fetch the list the first time the menu opens.
  useEffect(() => {
    if (open && !loaded) load();
  }, [open, loaded, load]);

  const handleApply = (view) => {
    const period = extractPeriod(view);
    if (!period) {
      toast.error(t('savedReports.missingDateRange'));
      return;
    }
    onApply?.(period);
    setOpen(false);
  };

  const handleDelete = async (event, view) => {
    event.stopPropagation();
    const ok = await confirm({
      title: t('savedReports.deleteSavedReport'),
      message: t('savedReports.deleteMessage', { name: view.name }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await savedViewService.remove(view.id);
      setViews((prev) => prev.filter((v) => v.id !== view.id));
      toast.success(deleted(t('savedReports.savedReportEntity')));
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: 'saved report' }));
    }
  };

  const openSave = () => {
    setName('');
    setOpen(false);
    setSaveOpen(true);
  };

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed || saving) return;
    // Persist only the resolved window so re-opening reproduces the exact range
    // (presetId kept so a preset bookmark re-highlights its pill).
    const period = currentPeriod
      ? {
          from: currentPeriod.from,
          to: currentPeriod.to,
          months: currentPeriod.months,
          presetId: currentPeriod.presetId ?? null,
        }
      : null;
    try {
      setSaving(true);
      const res = await savedViewService.create({
        resource: RESOURCE,
        name: trimmed,
        view_type: 'report',
        filters: { period },
      });
      const created = res?.data;
      if (created) setViews((prev) => [...prev, created]);
      toast.success(t('savedReports.reportSaved', { name: trimmed }));
      setSaveOpen(false);
      setName('');
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'save', entity: 'report' }));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div ref={buttonRef} className="inline-flex">
        <Button variant="secondary" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="menu">
          {t('savedReports.savedReports')}
          <svg className="ms-1 h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </Button>
      </div>

      <FloatingPopover
        open={open}
        anchorRef={buttonRef}
        onClose={() => setOpen(false)}
        placement="bottom-end"
        className="w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="py-1">
          <button
            type="button"
            onClick={openSave}
            className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-medium text-slate-700 transition-colors hover:bg-primary-50 hover:text-primary-700"
          >
            <svg className="h-4 w-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
            </svg>
            {t('savedReports.saveCurrentReport')}
          </button>

          <div className="border-t border-slate-100 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            {t('savedReports.savedReports')}
          </div>

          {loading ? (
            <p className="px-4 py-3 text-sm text-slate-500">{t('common:actions.loading')}</p>
          ) : views.length === 0 ? (
            <p className="px-4 py-3 text-sm text-slate-500">{t('savedReports.noSavedReports')}</p>
          ) : (
            <div className="max-h-64 overflow-auto py-1">
              {views.map((view) => (
                <div key={view.id} className="group/row flex items-center gap-1 px-2 py-0.5">
                  <button
                    type="button"
                    onClick={() => handleApply(view)}
                    className="min-w-0 flex-1 truncate rounded-md px-2 py-1.5 text-start text-sm text-slate-700 transition-colors hover:bg-slate-50"
                    title={view.name}
                  >
                    {view.name}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleDelete(e, view)}
                    className="rounded p-1 text-slate-400 opacity-0 transition-opacity hover:bg-red-50 hover:text-red-600 group-hover/row:opacity-100"
                    title={t('savedReports.deleteSavedReport')}
                    aria-label={t('savedReports.deleteSavedReport')}
                  >
                    <TrashIcon />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </FloatingPopover>

      <Modal
        isOpen={saveOpen}
        onClose={() => setSaveOpen(false)}
        title={t('savedReports.saveCurrentReport')}
        size="sm"
        placement="center"
        footer={(
          <>
            <Button variant="secondary" onClick={() => setSaveOpen(false)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSave} disabled={!name.trim() || saving}>
              {saving ? t('common:actions.saving') : t('common:actions.save')}
            </Button>
          </>
        )}
      >
        <Input
          id="saved-report-name"
          label={t('savedReports.reportName')}
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') handleSave(); }}
          placeholder={t('savedReports.namePlaceholder')}
          autoFocus
          required
        />
        <p className="mt-2 text-xs text-slate-500">{t('savedReports.hint')}</p>
      </Modal>

      <ConfirmDialogEl />
    </>
  );
}
