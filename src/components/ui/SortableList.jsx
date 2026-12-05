import { useTranslation } from 'react-i18next';
import Tooltip from './Tooltip';

/**
 * SortableList — generic list with up/down buttons.
 *
 * Props:
 *   items:       array of objects with a unique `id` field
 *   renderItem:  (item, index) => ReactNode — main row content
 *   onReorder:   (nextIds: number[]) => void — called with the new ordering after an up/down move
 *   className:   outer container classes
 *
 * Keeps state in the parent — this component is purely presentational.
 */
export default function SortableList({ items = [], renderItem, onReorder, className = '' }) {
  const { t } = useTranslation('common');
  const move = (fromIndex, direction) => {
    const toIndex = fromIndex + direction;
    if (toIndex < 0 || toIndex >= items.length) return;

    const next = [...items];
    [next[fromIndex], next[toIndex]] = [next[toIndex], next[fromIndex]];
    onReorder?.(next.map((item) => item.id));
  };

  if (items.length === 0) {
    return null;
  }

  return (
    <ul className={`divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white ${className}`}>
      {items.map((item, index) => (
        <li key={item.id} className="flex items-stretch">
          <div className="flex flex-col items-center justify-center border-e border-slate-100 bg-slate-50 px-1.5">
            <Tooltip title={t('ui.moveUp')}>
              <button
                type="button"
                onClick={() => move(index, -1)}
                disabled={index === 0}
                aria-label={t('ui.moveUp')}
                className="p-1 text-slate-400 hover:text-primary-600 disabled:opacity-30 disabled:hover:text-slate-400"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 15.75 7.5-7.5 7.5 7.5" />
                </svg>
              </button>
            </Tooltip>
            <Tooltip title={t('ui.moveDown')}>
              <button
                type="button"
                onClick={() => move(index, 1)}
                disabled={index === items.length - 1}
                aria-label={t('ui.moveDown')}
                className="p-1 text-slate-400 hover:text-primary-600 disabled:opacity-30 disabled:hover:text-slate-400"
              >
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
                </svg>
              </button>
            </Tooltip>
          </div>
          <div className="flex-1">{renderItem(item, index)}</div>
        </li>
      ))}
    </ul>
  );
}
