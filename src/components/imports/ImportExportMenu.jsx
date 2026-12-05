import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import FloatingPopover from '../ui/FloatingPopover';
import Tooltip from '../ui/Tooltip';
import ExportModal from '../records/ExportModal';
import SpreadsheetImport from './SpreadsheetImport';
import importService from '../../services/importService';

/**
 * The standard "⋮" Import/Export menu, extracted so pages that DON'T use
 * RecordsView (e.g. Tasks, Announcements) get the exact same four actions —
 * Import (CSV), Download demo CSV, Import from Sheet, Export — as every record
 * table. RecordsView builds these inline; this is the standalone twin.
 *
 * Props:
 *  - target: backend import target key (e.g. 'announcement', 'task')
 *  - label: human label (e.g. 'Announcements')
 *  - columns: [{ key, label }] used to build the client-side Export CSV
 *  - rows: the data array to export (the page's currently-loaded/visible rows)
 *  - onImported(result): called after a successful import so the page can refresh
 */
export default function ImportExportMenu({ target, label, columns = [], rows = [], onImported }) {
  const { t } = useTranslation('settings');
  const [open, setOpen] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [importSource, setImportSource] = useState('upload');
  const [showExport, setShowExport] = useState(false);
  const buttonRef = useRef(null);

  const handleExport = useCallback((config) => {
    const exportColumns = columns.filter((c) => c.key !== 'actions');
    const headers = exportColumns.map((c) => c.label);
    const body = rows.map((row) =>
      exportColumns.map((c) => exportValue(row[c.key]).replace(/"/g, '""'))
    );
    const csv = [headers.join(','), ...body.map((r) => r.map((v) => `"${v}"`).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${config?.name || target || 'export'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }, [columns, rows, target]);

  const actions = [
    { label: t('imports.importCsv'), icon: <DataMenuIcon name="upload" />, onClick: () => { setImportSource('upload'); setShowImport(true); } },
    { label: t('imports.downloadDemo'), icon: <DataMenuIcon name="download" />, onClick: () => importService.downloadDemo(target) },
    { label: t('imports.importFromSheet'), icon: <DataMenuIcon name="sheet" />, onClick: () => { setImportSource('google'); setShowImport(true); } },
    { label: t('common:actions.export'), icon: <DataMenuIcon name="export" />, onClick: () => setShowExport(true) },
  ];

  return (
    <div className="shrink-0">
      <Tooltip title={t('imports.title')} description={t('imports.description')}>
        <button
          ref={buttonRef}
          type="button"
          onClick={() => setOpen((c) => !c)}
          aria-expanded={open}
          aria-haspopup="dialog"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-500 shadow-sm transition-colors hover:border-slate-400 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-200"
          aria-label={t('imports.title')}
        >
          <MenuIcon />
        </button>
      </Tooltip>

      <FloatingPopover
        open={open}
        anchorRef={buttonRef}
        onClose={() => setOpen(false)}
        placement="bottom-end"
        className="w-56 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        group="records-toolbar"
      >
        <div>
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              onClick={() => { action.onClick?.(); setOpen(false); }}
              className="flex w-full items-center gap-2 px-4 py-3 text-start text-sm text-slate-700 transition-colors hover:bg-primary-50 hover:text-primary-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary-100"
            >
              <span className="h-4 w-4">{action.icon}</span>
              <span>{action.label}</span>
            </button>
          ))}
        </div>
      </FloatingPopover>

      <SpreadsheetImport
        target={target}
        label={label}
        defaultSource={importSource}
        isOpen={showImport}
        onClose={() => setShowImport(false)}
        onImported={(result) => onImported?.(result)}
      />

      <ExportModal
        isOpen={showExport}
        onClose={() => setShowExport(false)}
        onExport={handleExport}
        moduleLabel={label}
        totalCount={rows.length}
      />
    </div>
  );
}

function exportValue(value) {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(exportValue).join('; ');
  if (typeof value === 'object') return value.name || value.full_name || value.title || value.label || JSON.stringify(value);
  return String(value);
}

function MenuIcon() {
  return (
    <svg className="h-4 w-4" fill="currentColor" viewBox="0 0 24 24">
      <circle cx="12" cy="6" r="1.5" />
      <circle cx="12" cy="12" r="1.5" />
      <circle cx="12" cy="18" r="1.5" />
    </svg>
  );
}

function DataMenuIcon({ name }) {
  const paths = {
    upload: 'M7 16a4 4 0 01-.88-7.9 5 5 0 019.9-1A4.5 4.5 0 0117 16M9 13l3-3m0 0l3 3m-3-3v9',
    download: 'M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
    sheet: 'M9 17v-2m3 2v-4m3 4v-6M5 5h14a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2z',
    export: 'M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12',
  };
  return (
    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={paths[name] || paths.export} />
    </svg>
  );
}
