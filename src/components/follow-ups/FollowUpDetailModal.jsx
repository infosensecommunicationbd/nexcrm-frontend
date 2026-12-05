import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { useToast } from '../ui/Toast';
import { useConfirm } from '../ui/ConfirmDialog';
import { formatDate } from '../../utils/formatters';
import followUpService from '../../services/followUpService';

/* The follow-up's linked record (subject_type is class_basename of the followable
 * model) → its detail route, so "Open linked record" opens the related page. */
const SUBJECT_PATH = {
  Contact: '/contacts',
  Company: '/companies',
  Lead: '/leads',
  Deal: '/deals',
  Ticket: '/tickets',
};

const STATUS_TONES = {
  pending: 'bg-amber-50 text-amber-700',
  done: 'bg-emerald-50 text-emerald-700',
  cancelled: 'bg-slate-100 text-slate-500',
};

/* Parse a date-only YYYY-MM-DD as LOCAL time (avoid the UTC off-by-one). */
function localDate(iso) {
  return iso ? formatDate(String(iso).replace(/-/g, '/')) : '—';
}
function startOfToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

function Field({ label, children }) {
  return (
    <div>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <div className="mt-1 text-sm text-slate-800">{children}</div>
    </div>
  );
}

/**
 * Read-only details of a single follow-up with quick actions (mark done, open the
 * linked record, delete). Self-contained — it owns the complete/delete calls and
 * notifies the caller via onChanged so the host list can refresh.
 */
export default function FollowUpDetailModal({ open, onClose, followUp, onChanged }) {
  const { t } = useTranslation('common');
  const navigate = useNavigate();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [busy, setBusy] = useState(false);

  const fu = followUp || {};
  const base = fu.subject_type ? SUBJECT_PATH[fu.subject_type] : null;
  const target = base && fu.subject_id ? `${base}/${fu.subject_id}` : null;
  const overdue =
    fu.status === 'pending' && fu.due_date && new Date(String(fu.due_date).replace(/-/g, '/')) < startOfToday();

  const openRecord = () => {
    if (!target) return;
    onClose?.();
    navigate(target);
  };

  const markDone = async () => {
    setBusy(true);
    try {
      await followUpService.complete(fu.id);
      toast.success(t('followUps.markedDone'));
      onChanged?.();
      onClose?.();
    } catch (e) {
      toast.error(e?.response?.data?.message || e?.message || t('followUps.couldNotUpdate'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: t('followUps.deleteTitle'),
      message: t('followUps.deleteMessage', { title: fu.title }),
      confirmLabel: t('actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    setBusy(true);
    try {
      await followUpService.delete(fu.id);
      toast.success(t('followUps.deleted'));
      onChanged?.();
      onClose?.();
    } catch (e) {
      toast.error(e?.response?.data?.message || e?.message || t('followUps.couldNotDelete'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Modal
        isOpen={open && !!followUp}
        onClose={onClose}
        title={t('followUps.details')}
        size="lg"
        placement="right"
        footer={
          <>
            <button
              type="button"
              onClick={remove}
              disabled={busy}
              className="me-auto text-sm font-medium text-rose-600 hover:text-rose-700 disabled:opacity-50"
            >
              {t('actions.delete')}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-sm font-medium text-slate-500 hover:text-slate-700"
            >
              {t('actions.close')}
            </button>
            {fu.status === 'pending' ? (
              <Button onClick={markDone} disabled={busy}>
                {busy ? t('actions.saving') : t('followUps.markDone')}
              </Button>
            ) : null}
          </>
        }
      >
        <div className="space-y-5">
          <div className="flex items-start justify-between gap-3">
            <h3 className="text-base font-semibold text-slate-900">{fu.title || t('followUps.followUp')}</h3>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                STATUS_TONES[fu.status] || STATUS_TONES.pending
              }`}
            >
              {fu.status || 'pending'}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t('labels:DUE_DATE')}>
              <span className={overdue ? 'font-medium text-rose-600' : ''}>
                {localDate(fu.due_date)}
                {overdue ? ` · ${t('followUps.overdue')}` : ''}
              </span>
            </Field>
            <Field label={t('followUps.assignedTo')}>{fu.assignee || t('followUps.unassigned')}</Field>
          </div>

          {fu.subject_type ? (
            <Field label={t('followUps.linkedTo')}>
              <div className="flex items-center justify-between gap-3">
                <span className="truncate">
                  {fu.subject_type}
                  {fu.subject_label ? `: ${fu.subject_label}` : ''}
                </span>
                {target ? (
                  <button
                    type="button"
                    onClick={openRecord}
                    className="shrink-0 text-xs font-semibold text-primary-600 hover:text-primary-700"
                  >
                    {t('followUps.openRecord')}
                  </button>
                ) : null}
              </div>
            </Field>
          ) : null}

          {fu.notes ? (
            <Field label={t('labels:NOTES')}>
              <p className="whitespace-pre-wrap text-sm text-slate-600">{fu.notes}</p>
            </Field>
          ) : null}
        </div>
      </Modal>
      <ConfirmDialogEl />
    </>
  );
}
