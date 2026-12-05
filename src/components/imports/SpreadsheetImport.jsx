import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Modal, Select } from '../index';
import cloudDocumentsService from '../../services/cloudDocumentsService';
import importService from '../../services/importService';

const unwrap = (res) => res?.data?.data ?? res?.data ?? null;

/**
 * Imports spreadsheet rows into NexCRM records. Two sources: a NexCRM-created
 * Google Sheet (read via the Sheets API) or an uploaded .xlsx/.csv. A preview/
 * validate step runs before any records are written. Fully driven by `target`
 * (column layout, demo rows, and parsing all come from the backend's
 * ImportTemplates), so adding a target needs no change here.
 *
 * Props:
 *  - target: backend import target key — 'client_po' | 'invoice' | 'vendor_cost'
 *    | 'contact' | 'company' | 'lead' | 'deal' | 'client' | 'product'
 *    | 'inventory' | 'quotation'
 *  - label: human label for the target (e.g. "Client PO")
 *  - context: { deal_id, sub_deal_id } — links for created records (only the
 *    deal-bound targets use these; omitted for standalone targets)
 *  - sheetScope: { documentable_type, documentable_id } — which cloud sheets to list
 *  - defaultSource: 'google' | 'upload' — which source tab is selected on open
 *  - isOpen, onClose, onImported(result)
 */
export default function SpreadsheetImport({ target, label, context = {}, sheetScope = {}, defaultSource = 'google', isOpen, onClose, onImported }) {
  const { t } = useTranslation('settings');
  const [source, setSource] = useState(defaultSource); // 'google' | 'upload'
  const [sheets, setSheets] = useState([]);
  const [sheetId, setSheetId] = useState('');
  const [creatingSheet, setCreatingSheet] = useState(false);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const loadSheets = useCallback(() => {
    cloudDocumentsService.list(sheetScope)
      .then((res) => setSheets((unwrap(res) || []).filter((d) => d.doc_type === 'sheet')))
      .catch(() => setSheets([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sheetScope?.documentable_type, sheetScope?.documentable_id]);

  useEffect(() => {
    if (isOpen) {
      setSource(defaultSource); setSheetId(''); setFile(null);
      setPreview(null); setResult(null); setError(null);
      loadSheets();
    }
  }, [isOpen, defaultSource, loadSheets]);

  const buildPayload = () => {
    if (source === 'upload') {
      const fd = new FormData();
      fd.append('target', target);
      if (file) fd.append('file', file);
      if (context.deal_id) fd.append('deal_id', context.deal_id);
      if (context.sub_deal_id) fd.append('sub_deal_id', context.sub_deal_id);
      return fd;
    }
    return { target, google_file_id: sheetId, ...context };
  };

  const sourceReady = source === 'upload' ? !!file : !!sheetId;

  const handleCreateSheet = async () => {
    setCreatingSheet(true);
    setError(null);
    try {
      const res = await cloudDocumentsService.create({
        title: t('imports.sheetTitle', { label }),
        doc_type: 'sheet',
        template: target,
        ...sheetScope,
      });
      const created = unwrap(res);
      await loadSheets();
      if (created?.id) setSheetId(String(created.google_file_id));
      if (created?.web_view_link) window.open(created.web_view_link, '_blank', 'noopener');
    } catch (err) {
      setError(err?.response?.data?.message || t('imports.createSheetFailed'));
    } finally {
      setCreatingSheet(false);
    }
  };

  const handlePreview = async () => {
    setBusy(true); setError(null); setPreview(null);
    try {
      const res = await importService.preview(buildPayload());
      setPreview(unwrap(res));
    } catch (err) {
      setError(err?.response?.data?.message || t('imports.readFailed'));
    } finally {
      setBusy(false);
    }
  };

  const handleImport = async () => {
    setBusy(true); setError(null);
    try {
      const res = source === 'upload'
        ? await importService.importUpload(buildPayload())
        : await importService.importGoogleSheet(buildPayload());
      const data = unwrap(res);
      setResult(data);
      onImported?.(data);
    } catch (err) {
      setError(err?.response?.data?.message || t('imports.importFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={t('imports.titleWithLabel', { label })}
      footer={(
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => importService.downloadTemplate(target)}
            className="text-xs font-medium text-primary-600 hover:text-primary-800"
          >
            {t('imports.downloadTemplate')}
          </button>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>{t('common:actions.close')}</Button>
            {!result && (
              <>
                <Button variant="secondary" onClick={handlePreview} disabled={!sourceReady || busy}>
                  {busy ? t('imports.reading') : t('imports.preview')}
                </Button>
                <Button onClick={handleImport} disabled={!sourceReady || busy}>
                  {busy ? t('imports.importing') : t('common:actions.import')}
                </Button>
              </>
            )}
          </div>
        </div>
      )}
    >
      {result ? (
        <div className="space-y-3">
          <div className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">
            {t('imports.resultImported', { count: result.created })}{result.skipped ? <>, {t('imports.resultSkipped', { count: result.skipped })}</> : null}
          </div>
          {Array.isArray(result.errors) && result.errors.length > 0 && (
            <ImportErrors errors={result.errors} />
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Source switch */}
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
            {[
              { key: 'google', labelKey: 'imports.fromGoogleSheet' },
              { key: 'upload', labelKey: 'imports.uploadFile' },
            ].map((option) => (
              <button
                key={option.key}
                type="button"
                onClick={() => { setSource(option.key); setPreview(null); }}
                className={`rounded-md px-3 py-1.5 text-sm font-medium transition ${
                  source === option.key ? 'bg-white text-primary-600 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {t(option.labelKey)}
              </button>
            ))}
          </div>

          {source === 'google' ? (
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-700">{t('imports.chooseSheet')}</label>
              {sheets.length > 0 ? (
                <Select
                  value={sheetId}
                  onChange={(e) => setSheetId(e.target.value)}
                  placeholder={t('imports.selectSheet')}
                  options={sheets.map((s) => ({ value: s.google_file_id, label: s.title }))}
                />
              ) : (
                <p className="text-xs text-slate-500">{t('imports.noSheets')}</p>
              )}
              <div>
                <Button size="sm" variant="secondary" onClick={handleCreateSheet} disabled={creatingSheet}>
                  {creatingSheet ? t('imports.creating') : t('imports.newTemplateSheet', { label })}
                </Button>
              </div>
              <p className="text-xs text-slate-400">
                {t('imports.fillSheetHint')}
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              <label className="block text-sm font-medium text-slate-700">{t('imports.uploadLabel')}</label>
              <input
                type="file"
                accept=".csv,.xlsx,.txt"
                onChange={(e) => { setFile(e.target.files?.[0] || null); setPreview(null); }}
                className="block w-full text-sm text-slate-600 file:me-3 file:rounded-md file:border-0 file:bg-primary-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary-700 hover:file:bg-primary-100"
              />
            </div>
          )}

          {error && <p className="text-sm text-red-600">{error}</p>}

          {preview && (
            <div className="rounded-lg border border-slate-200">
              <div className="border-b border-slate-100 px-3 py-2 text-xs font-medium text-slate-500">
                {t('imports.previewSummary', { count: preview.total })}
                {Array.isArray(preview.errors) && preview.errors.length > 0 ? t('imports.previewIssues', { count: preview.errors.length }) : t('imports.previewAllValid')}
              </div>
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-50">
                {(preview.sample || []).map((s) => (
                  <div key={s.row} className="flex items-start gap-2 px-3 py-1.5 text-xs">
                    <span className={`mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full ${s.valid ? 'bg-green-500' : 'bg-red-500'}`} />
                    <span className="flex-1 text-slate-600">
                      <span className="text-slate-400">{t('imports.rowLabel', { row: s.row })}</span> {s.summary || '—'}
                      {s.error && <span className="text-red-500"> · {s.error}</span>}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function ImportErrors({ errors }) {
  const { t } = useTranslation('settings');
  return (
    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
      <p className="mb-1 text-xs font-semibold text-amber-800">{t('imports.skippedRows')}</p>
      <ul className="max-h-40 space-y-0.5 overflow-y-auto text-xs text-amber-700">
        {errors.map((e, i) => (
          <li key={i}>{e.row ? `${t('imports.rowLabel', { row: e.row })} ` : ''}{e.message}</li>
        ))}
      </ul>
    </div>
  );
}
