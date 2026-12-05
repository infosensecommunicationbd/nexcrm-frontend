import { useState, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import Modal from '../ui/Modal';
import Badge from '../ui/Badge';
import Button from '../ui/Button';
import dealService from '../../services/dealService';
import { formatCurrency } from '../../utils/formatters';
import {
  DEAL_STAGE_BADGE_COLOR,
  DEAL_LIFECYCLE_BADGE_COLOR,
} from '../../constants/crmOptions';

// Header gradient per accent — literal class strings (Tailwind can't see interpolated names).
const ACCENT = {
  primary: 'from-primary-500 to-primary-700',
  amber: 'from-amber-500 to-amber-600',
  emerald: 'from-emerald-500 to-emerald-700',
  rose: 'from-rose-500 to-rose-700',
};

function StepPip({ n, label, active, done }) {
  return (
    <div className="flex items-center gap-2">
      <span
        className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold transition-colors ${
          active ? 'bg-white text-slate-900' : 'bg-white/25 text-white'
        }`}
      >
        {done ? (
          <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        ) : n}
      </span>
      <span className={`text-sm font-medium ${active ? 'text-white' : 'text-white/70'}`}>{label}</span>
    </div>
  );
}

function DealCard({ deal, selected, onClick }) {
  const { t } = useTranslation('finance');
  return (
    <button
      type="button"
      onClick={onClick}
      className={`group flex w-full flex-col gap-2 rounded-xl border bg-white p-4 text-start transition focus:outline-none focus:ring-2 focus:ring-primary-400 ${
        selected ? 'border-primary-400 ring-2 ring-primary-200' : 'border-slate-200 hover:border-primary-400 hover:shadow-md'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="font-semibold text-slate-900 line-clamp-1">{deal.title}</span>
        <span className="shrink-0 text-sm font-semibold text-emerald-700">{formatCurrency(deal.value)}</span>
      </div>
      <div className="text-xs text-slate-500 line-clamp-1">
        {deal.company?.name || t('wizard.noCompany')}
        {deal.contact?.full_name ? ` · ${deal.contact.full_name}` : ''}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge color={DEAL_STAGE_BADGE_COLOR[deal.stage] || 'gray'}>{t(`dealStage.${deal.stage}`, { defaultValue: deal.stage })}</Badge>
        {deal.lifecycle_status && (
          <Badge color={DEAL_LIFECYCLE_BADGE_COLOR[deal.lifecycle_status] || 'gray'}>
            {t(`dealLifecycle.${deal.lifecycle_status}`, { defaultValue: deal.lifecycle_status })}
          </Badge>
        )}
      </div>
    </button>
  );
}

/**
 * DealFirstCreateModal — a reusable, eye-catching right-drawer wizard for the
 * Finance "create" flows. Step 1 always picks the parent DEAL (searchable card
 * list); step 2 renders the host page's own fields via the render-prop child
 * `(deal) => JSX`. The wizard owns deal loading/search, the gradient header, the
 * step indicator, the selected-deal chip, and the footer; the page owns its form
 * state, validation, and the actual create call (via `onSubmit(deal)`).
 */
export default function DealFirstCreateModal({
  isOpen,
  onClose,
  icon = null,
  accent = 'primary',
  title,
  subtitle,
  detailStepLabel,
  submitLabel,
  submitting = false,
  canSubmit = true,
  error = '',
  onSubmit,
  children,
}) {
  const { t } = useTranslation('finance');
  const detailStepLabelText = detailStepLabel ?? t('wizard.details');
  const submitLabelText = submitLabel ?? t('common:actions.create');
  const [step, setStep] = useState(1);
  const [selectedDeal, setSelectedDeal] = useState(null);
  const [deals, setDeals] = useState([]);
  const [dealsLoading, setDealsLoading] = useState(false);
  const [dealSearch, setDealSearch] = useState('');

  // Reset to a clean wizard whenever it opens (reset on OPEN, not close, so the
  // 220ms slide-out doesn't flash step 1).
  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setSelectedDeal(null);
    setDealSearch('');
  }, [isOpen]);

  // Debounced server-side deal search.
  useEffect(() => {
    if (!isOpen) return undefined;
    let alive = true;
    setDealsLoading(true);
    const t = setTimeout(async () => {
      try {
        const res = await dealService.getAll({
          search: dealSearch || undefined,
          per_page: 25,
          sort_by: 'created_at',
          sort_order: 'desc',
        });
        if (alive) setDeals(res.data?.items || []);
      } catch {
        if (alive) setDeals([]);
      } finally {
        if (alive) setDealsLoading(false);
      }
    }, 300);
    return () => { alive = false; clearTimeout(t); };
  }, [isOpen, dealSearch]);

  const pickDeal = (deal) => { setSelectedDeal(deal); setStep(2); };

  const footer =
    step === 1 ? (
      <Button variant="secondary" onClick={onClose}>{t('common:actions.cancel')}</Button>
    ) : (
      <div className="flex w-full items-center justify-between">
        <Button variant="secondary" onClick={() => setStep(1)}>{t('common:actions.back')}</Button>
        <Button onClick={() => onSubmit?.(selectedDeal)} disabled={submitting || !canSubmit}>
          {submitting ? t('common:actions.saving') : submitLabelText}
        </Button>
      </div>
    );

  return (
    <Modal isOpen={isOpen} onClose={onClose} placement="right" size="lg" hideHeader footer={footer}>
      {/* Gradient header — bleeds to the drawer edges over the body's px-6 py-4 padding. */}
      <div className={`-mx-6 -mt-4 mb-5 bg-gradient-to-br ${ACCENT[accent] || ACCENT.primary} px-6 py-5 text-white`}>
        <div className="flex items-start gap-3">
          {icon && (
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm">
              {icon}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="text-lg font-semibold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-sm text-white/80">{subtitle}</p>}
          </div>
        </div>
        <div className="mt-5 flex items-center gap-3">
          <StepPip n={1} label={t('wizard.selectDeal')} active={step === 1} done={step === 2} />
          <div className="h-px flex-1 bg-white/30" />
          <StepPip n={2} label={detailStepLabelText} active={step === 2} />
        </div>
      </div>

      {step === 1 ? (
        <div>
          <div className="relative mb-3">
            <svg className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z" />
            </svg>
            <input
              type="text"
              value={dealSearch}
              onChange={(e) => setDealSearch(e.target.value)}
              placeholder={t('wizard.searchPlaceholder')}
              className="w-full rounded-lg border border-slate-300 py-2 ps-9 pe-3 text-sm focus:border-primary-400 focus:outline-none focus:ring-2 focus:ring-primary-100"
            />
          </div>

          <div className="max-h-[55vh] space-y-2 overflow-y-auto pe-1">
            {dealsLoading ? (
              [0, 1, 2].map((i) => (
                <div key={i} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
                  <div className="mt-2 h-3 w-1/3 animate-pulse rounded bg-slate-100" />
                  <div className="mt-3 h-5 w-20 animate-pulse rounded bg-slate-100" />
                </div>
              ))
            ) : deals.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 px-4 py-10 text-center">
                <p className="text-sm font-medium text-slate-600">
                  {dealSearch ? t('wizard.noDealsMatch', { search: dealSearch }) : t('wizard.noDealsYet')}
                </p>
                <p className="mt-1 text-xs text-slate-400">
                  {dealSearch ? t('wizard.tryDifferentSearch') : t('wizard.createDealFirst')}
                </p>
              </div>
            ) : (
              deals.map((d) => (
                <DealCard key={d.id} deal={d} selected={selectedDeal?.id === d.id} onClick={() => pickDeal(d)} />
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Selected-deal summary chip */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{selectedDeal?.title}</p>
              <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                <span className="truncate">{selectedDeal?.company?.name || t('wizard.noCompany')}</span>
                <span className="font-semibold text-emerald-700">{formatCurrency(selectedDeal?.value)}</span>
                {selectedDeal?.stage && (
                  <Badge color={DEAL_STAGE_BADGE_COLOR[selectedDeal.stage] || 'gray'}>
                    {t(`dealStage.${selectedDeal.stage}`, { defaultValue: selectedDeal.stage })}
                  </Badge>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setStep(1)}
              className="shrink-0 text-sm font-medium text-primary-600 hover:text-primary-700 hover:underline"
            >
              {t('actions.change')}
            </button>
          </div>

          <div>
            <h3 className="mb-3 text-sm font-semibold text-slate-900">{detailStepLabelText}</h3>
            {error && <p className="mb-3 rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-600">{error}</p>}
            {typeof children === 'function' ? children(selectedDeal) : children}
          </div>
        </div>
      )}
    </Modal>
  );
}
