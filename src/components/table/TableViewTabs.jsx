import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LABELS } from '../../constants/labels';
import Tooltip from '../ui/Tooltip';

export default function TableViewTabs({
  moduleLabel = '',
  totalCount = 0,
  tabs = [],
  activeTabId = 'all',
  onTabChange,
  onTabClose,
  onAddTab,
}) {
  const { t } = useTranslation('common');
  const [showAddInput, setShowAddInput] = useState(false);
  const [newTabName, setNewTabName] = useState('');

  const handleAdd = () => {
    if (newTabName.trim()) {
      onAddTab?.(newTabName.trim());
      setNewTabName('');
      setShowAddInput(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') handleAdd();
    if (e.key === 'Escape') { setShowAddInput(false); setNewTabName(''); }
  };

  return (
    <div className="flex items-center border-b border-slate-200 bg-white px-4 overflow-x-auto">
      {/* Default "All" tab */}
      <button
        onClick={() => onTabChange?.('all')}
        className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
          activeTabId === 'all'
            ? 'border-primary-600 text-primary-700'
            : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
        }`}
      >
        {LABELS.ALL} {moduleLabel}
        {totalCount > 0 && (
          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
            activeTabId === 'all'
              ? 'bg-primary-100 text-primary-700'
              : 'bg-slate-100 text-slate-600'
          }`}>
            {totalCount.toLocaleString()}
          </span>
        )}
      </button>

      {/* Saved view tabs */}
      {tabs.map((tab) => (
        <button
          key={tab.id}
          onClick={() => onTabChange?.(tab.id)}
          className={`group inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
            activeTabId === tab.id
              ? 'border-primary-600 text-primary-700'
              : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
          }`}
        >
          {tab.name}
          {onTabClose && (
            <span
              onClick={(e) => { e.stopPropagation(); onTabClose(tab.id); }}
              className="inline-flex items-center justify-center w-4 h-4 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-200 opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </span>
          )}
        </button>
      ))}

      {/* Add tab */}
      {onAddTab && (
        <>
          {showAddInput ? (
            <div className="inline-flex items-center gap-1 px-2 py-1.5">
              <input
                type="text"
                value={newTabName}
                onChange={(e) => setNewTabName(e.target.value)}
                onKeyDown={handleKeyDown}
                onBlur={() => { if (!newTabName.trim()) { setShowAddInput(false); } }}
                autoFocus
                placeholder={t('table.viewNamePlaceholder')}
                className="w-32 px-2 py-1 text-sm border border-slate-200 rounded focus:outline-none focus:ring-1 focus:ring-primary-500"
              />
              <button
                onClick={handleAdd}
                className="px-2 py-1 text-xs font-medium text-primary-600 hover:text-primary-700"
              >
                {LABELS.SAVE_CHANGES}
              </button>
            </div>
          ) : (
            <Tooltip title={LABELS.ADD_VIEW}>
              <button
                onClick={() => setShowAddInput(true)}
                className="inline-flex items-center justify-center w-8 h-8 ms-1 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
              </button>
            </Tooltip>
          )}
        </>
      )}
    </div>
  );
}
