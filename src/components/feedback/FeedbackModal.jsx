import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Select from '../ui/Select';
import Textarea from '../ui/Textarea';
import StarRating from '../ui/StarRating';
import feedbackService from '../../services/feedbackService';
import useAutoDismiss from '../../hooks/useAutoDismiss';

const CATEGORY_VALUES = ['', 'feature', 'bug', 'ux', 'performance', 'other'];

const EMPTY = { rating: 0, category: '', details: '' };

export default function FeedbackModal({ isOpen, onClose }) {
  const { t } = useTranslation('marketing');
  const { t: tc } = useTranslation('common');
  const [form, setForm] = useState(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  const categoryOptions = CATEGORY_VALUES.map((value) => ({
    value,
    label: value === '' ? t('feedback.categories.placeholder') : t(`feedback.categories.${value}`),
  }));

  useAutoDismiss(error, setError, 6000);

  // Reset every time the modal opens.
  useEffect(() => {
    if (isOpen) {
      setForm(EMPTY);
      setError(null);
      setDone(false);
      setSubmitting(false);
    }
  }, [isOpen]);

  // Auto-close shortly after a successful submission.
  useEffect(() => {
    if (!done) return undefined;
    const t = setTimeout(() => onClose?.(), 1500);
    return () => clearTimeout(t);
  }, [done, onClose]);

  const submit = async () => {
    if (!form.rating || submitting) return; // rating is required
    setSubmitting(true);
    setError(null);
    try {
      await feedbackService.submit({
        rating: form.rating,
        category: form.category || null,
        details: form.details.trim(),
        context: window.location.pathname, // where the user was when giving feedback
      });
      setDone(true);
    } catch (err) {
      setError(err?.message || t('feedback.submitErrorFallback'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('feedback.title')}
      size="md"
      footer={done ? (
        <Button onClick={onClose}>{tc('actions.close')}</Button>
      ) : (
        <>
          <Button variant="secondary" onClick={onClose} disabled={submitting}>{tc('actions.cancel')}</Button>
          <Button onClick={submit} disabled={submitting || !form.rating}>
            {submitting ? t('shared.sending') : t('feedback.send')}
          </Button>
        </>
      )}
    >
      {done ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {t('feedback.thanks')}
        </div>
      ) : (
        <div className="space-y-4">
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
          )}
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-900">
              {t('feedback.ratingQuestion')} <span className="text-red-500">*</span>
            </label>
            <StarRating
              value={form.rating}
              size={28}
              onChange={(n) => setForm((f) => ({ ...f, rating: n }))}
            />
          </div>
          <Select
            label={t('feedback.category')}
            value={form.category}
            options={categoryOptions}
            onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
          />
          <Textarea
            id="feedback-details"
            label={t('feedback.details')}
            rows={5}
            placeholder={t('feedback.detailsPlaceholder')}
            value={form.details}
            onChange={(e) => setForm((f) => ({ ...f, details: e.target.value }))}
          />
        </div>
      )}
    </Modal>
  );
}
