import { useEffect, useState } from 'react';
import { Button, Input, Textarea, Modal, LoadingState } from '../../components';
import { useConfirm } from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import { getErrorMessage } from '../../utils/apiError';
import { created, updated, deleted } from '../../constants/messages';
import cannedReplyService from '../../services/cannedReplyService';
import { useTranslation } from 'react-i18next';

/**
 * Manage canned (saved) replies: list + add/edit/delete. Opened from the ticket
 * composer's "Insert canned reply" menu. Lean modal mirroring the app's modal
 * styling; calls back via onChanged so the composer can refresh its list.
 */
export default function CannedReplyManager({ open, onClose, onChanged }) {
  const { t } = useTranslation('support');
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [replies, setReplies] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(null); // null = not editing, {} = new, {id...} = existing
  const [form, setForm] = useState({ title: '', body: '', category: '' });
  const [formErrors, setFormErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const res = await cannedReplyService.getAll();
      setReplies(res.data?.items || []);
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'load', entity: t('entities.cannedReplies') }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) { load(); setEditing(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const startNew = () => { setForm({ title: '', body: '', category: '' }); setFormErrors({}); setEditing({}); };
  const startEdit = (r) => { setForm({ title: r.title || '', body: r.body || '', category: r.category || '' }); setFormErrors({}); setEditing(r); };

  const handleSave = async () => {
    const errors = {};
    if (!form.title.trim()) errors.title = t('canned.titleRequired');
    if (!form.body.trim()) errors.body = t('canned.bodyRequired');
    if (Object.keys(errors).length) { setFormErrors(errors); return; }
    try {
      setSaving(true);
      // Send an emptied category as explicit null (backend rule is nullable) so it can be cleared on update.
      const trimmedCat = form.category.trim();
      const payload = { title: form.title.trim(), body: form.body, category: trimmedCat === '' ? null : trimmedCat };
      if (editing?.id) {
        await cannedReplyService.update(editing.id, payload);
        toast.success(updated(t('entities.cannedReply')));
      } else {
        await cannedReplyService.create(payload);
        toast.success(created(t('entities.cannedReply')));
      }
      setEditing(null);
      await load();
      onChanged?.();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: editing?.id ? 'update' : 'create', entity: t('entities.cannedReply') }));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (r) => {
    const ok = await confirm({
      title: t('canned.deleteTitle'),
      message: t('canned.deleteMessage', { title: r.title }),
      confirmLabel: t('common:actions.delete'),
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await cannedReplyService.remove(r.id);
      toast.success(deleted(t('entities.cannedReply')));
      await load();
      onChanged?.();
    } catch (err) {
      toast.error(getErrorMessage(err, { action: 'delete', entity: t('entities.cannedReply') }));
    }
  };

  return (
    <Modal
      isOpen={open}
      onClose={onClose}
      title={t('canned.title')}
      placement="right"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>{t('common:actions.close')}</Button>
        </div>
      }
    >
      {editing ? (
        <div className="space-y-4">
          <Input
            label={t('fields.title')}
            value={form.title}
            onChange={(e) => { setForm((f) => ({ ...f, title: e.target.value })); setFormErrors((p) => ({ ...p, title: '' })); }}
            error={formErrors.title}
            required
          />
          <Input
            label={t('fields.category')}
            value={form.category}
            onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
            placeholder={t('canned.categoryPlaceholder')}
          />
          <Textarea
            label={t('fields.body')}
            rows={6}
            value={form.body}
            onChange={(e) => { setForm((f) => ({ ...f, body: e.target.value })); setFormErrors((p) => ({ ...p, body: '' })); }}
            error={formErrors.body}
            required
          />
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <Button variant="secondary" onClick={() => setEditing(null)}>{t('common:actions.cancel')}</Button>
            <Button onClick={handleSave} disabled={saving}>{saving ? t('common:actions.saving') : (editing?.id ? t('actions.saveChanges') : t('canned.addReplyButton'))}</Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex justify-end">
            <Button size="sm" onClick={startNew}>{t('canned.addReply')}</Button>
          </div>
          {loading ? (
            <LoadingState className="py-12" spinnerClassName="h-8 w-8" />
          ) : replies.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 py-10 text-center text-sm text-slate-400">
              {t('canned.empty')}
            </p>
          ) : (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
              {replies.map((r) => (
                <div key={r.id} className="flex items-start justify-between gap-3 p-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-800">
                      {r.title}
                      {r.category ? <span className="ms-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">{r.category}</span> : null}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">{r.body}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button type="button" onClick={() => startEdit(r)} className="text-xs font-medium text-primary-600 hover:underline">{t('common:actions.edit')}</button>
                    <button type="button" onClick={() => handleDelete(r)} className="text-xs font-medium text-rose-600 hover:underline">{t('common:actions.delete')}</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      <ConfirmDialogEl />
    </Modal>
  );
}
