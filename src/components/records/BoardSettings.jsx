import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import OverlayPortal from '../ui/OverlayPortal';
import Select from '../ui/Select';

function InfoIcon() {
  return (
    <svg className="h-3.5 w-3.5 text-slate-400" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" d="m11.25 11.25.041-.02a.75.75 0 0 1 1.063.852l-.708 2.836a.75.75 0 0 0 1.063.853l.041-.021M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-9-3.75h.008v.008H12V8.25Z" />
    </svg>
  );
}

/**
 * BoardSettings — right-side drawer for configuring board view.
 *
 * Props:
 *   isOpen, onClose
 *   groupBy: string (current grouping field key)
 *   groupOptions: Array<{ value, label }> — available grouping fields
 *   onGroupByChange(nextKey)
 *   cardFields: { title, subtitle, badge, count } — which card elements to show
 *   onCardFieldsChange(next)
 */
export default function BoardSettings({
  isOpen,
  onClose,
  groupBy = '',
  groupOptions = [],
  onGroupByChange,
  cardFields = { title: true, subtitle: true, badge: true, count: true },
  onCardFieldsChange,
}) {
  const { t } = useTranslation('records');
  const [cardSetupOpen, setCardSetupOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleEscape = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.body.style.overflow = '';
      document.removeEventListener('keydown', handleEscape);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const activeGroup = groupOptions.find((o) => o.value === groupBy) || groupOptions[0];

  const toggleCardField = (key) => {
    onCardFieldsChange?.({ ...cardFields, [key]: !cardFields[key] });
  };

  return (
    <OverlayPortal>
      <div className="fixed inset-0 z-[85]">
        <div className="absolute inset-0 bg-slate-900/30 backdrop-blur-sm" onClick={onClose} />

        <div className="absolute inset-y-0 end-0 flex w-full max-w-[26rem] flex-col border-s border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <h2 className="text-lg font-semibold text-slate-900">{t('settings.boardSettings')}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('settings.closeBoard')}
              className="text-slate-400 transition-colors hover:text-slate-600"
            >
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-6 py-6">
            {/* Group board by */}
            <div className="rounded-xl border border-primary-100 bg-primary-50/40 p-4">
              <div className="mb-2 flex items-center gap-1.5">
                <h3 className="text-sm font-semibold text-slate-900">{t('settings.groupBoardBy')}</h3>
                <InfoIcon />
              </div>
              {groupOptions.length > 0 ? (
                <Select
                  id="board-group-by"
                  name="board-group-by"
                  value={groupBy}
                  options={groupOptions}
                  onChange={(e) => onGroupByChange?.(e.target.value)}
                  searchable
                />
              ) : (
                <p className="rounded-lg border border-dashed border-slate-200 bg-white px-3 py-2 text-sm text-slate-500">
                  {activeGroup?.label || t('settings.noGrouping')}
                </p>
              )}
            </div>

            {/* Card setup */}
            <div className="mt-5 rounded-xl border border-slate-200 bg-white">
              <button
                type="button"
                onClick={() => setCardSetupOpen((c) => !c)}
                className="flex w-full items-center justify-between px-4 py-4 text-start"
              >
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-semibold text-slate-900">{t('settings.cardSetup')}</span>
                  <InfoIcon />
                </div>
                <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50">
                  {t('common:actions.edit')}
                  <svg className={`h-3 w-3 transition-transform ${cardSetupOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                  </svg>
                </span>
              </button>
              {cardSetupOpen ? (
                <div className="space-y-1 border-t border-slate-100 p-3">
                  {[
                    { key: 'title', label: t('settings.cardTitle') },
                    { key: 'subtitle', label: t('settings.cardSubtitle') },
                    { key: 'badge', label: t('settings.statusBadge') },
                    { key: 'count', label: t('settings.columnCount') },
                  ].map((item) => (
                    <label
                      key={item.key}
                      className="flex cursor-pointer items-center justify-between rounded-lg px-3 py-2 text-sm text-slate-700 transition-colors hover:bg-slate-50"
                    >
                      <span>{item.label}</span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          toggleCardField(item.key);
                        }}
                        className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${
                          cardFields[item.key] ? 'bg-primary-600' : 'bg-slate-200'
                        }`}
                        aria-pressed={cardFields[item.key]}
                      >
                        <span
                          className="inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform"
                          style={{ transform: cardFields[item.key] ? 'translateX(18px)' : 'translateX(2px)' }}
                        />
                      </button>
                    </label>
                  ))}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    </OverlayPortal>
  );
}
