/**
 * ClientDocuments — Client portal: folders & documents shared with this client.
 * View / download only.
 */
import { useState, useEffect, useCallback } from 'react';
import { PageHeader, LoadingState, ErrorState } from '../../components';
import { formatDate } from '../../utils/formatters';
import clientPortalService from '../../services/clientPortalService';
import { useToast } from '../../components/ui/Toast';
import { useTranslation } from 'react-i18next';
import { getErrorMessage } from '../../utils/apiError';

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${n} B`;
}

export default function ClientDocuments() {
  const { t } = useTranslation('portal');
  const toast = useToast();
  const [stack, setStack] = useState([]); // [{id, name}]
  const [data, setData] = useState({ folders: [], sales_documents: [], cloud_documents: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const current = stack[stack.length - 1] || null;

  const load = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const wrapper = current
        ? await clientPortalService.getDocumentFolderContents(current.id)
        : await clientPortalService.getDocuments();
      const payload = wrapper?.data || {};
      setData({
        folders: payload.folders || [],
        sales_documents: payload.sales_documents || [],
        cloud_documents: payload.cloud_documents || [],
      });
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'your documents' }));
    } finally {
      setLoading(false);
    }
  }, [current]);

  useEffect(() => { load(); }, [load]);

  const download = async (doc) => {
    try { await clientPortalService.downloadSharedDocument(doc.id, doc.original_name || doc.name); }
    catch (err) { toast.error(getErrorMessage(err, { fallback: t('documents.downloadFailed') })); }
  };

  return (
    <div className="space-y-6">
      <PageHeader title={t('documents.title')} subtitle={t('documents.subtitle')} />

      {/* Breadcrumb */}
      <div className="flex items-center gap-1 text-sm text-slate-500">
        <button type="button" onClick={() => setStack([])} className="hover:text-primary-600">{t('documents.sharedWithMe')}</button>
        {stack.map((f, i) => (
          <span key={f.id} className="flex items-center gap-1">
            <span className="text-slate-300">/</span>
            <button type="button" onClick={() => setStack(stack.slice(0, i + 1))} className="hover:text-primary-600">{f.name}</button>
          </span>
        ))}
      </div>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={load} />
      ) : (data.folders.length === 0 && data.sales_documents.length === 0 && data.cloud_documents.length === 0) ? (
        <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 py-12 text-center text-sm text-slate-400">
          {t('documents.empty')}
        </p>
      ) : (
        <div className="space-y-5">
          {data.folders.length > 0 && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {data.folders.map((f) => (
                <button key={f.id} type="button" onClick={() => setStack([...stack, { id: f.id, name: f.name }])}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-start hover:shadow-sm">
                  <svg className="h-5 w-5 shrink-0 text-amber-500" fill="currentColor" viewBox="0 0 20 20"><path d="M2 5a2 2 0 012-2h4l2 2h6a2 2 0 012 2v7a2 2 0 01-2 2H4a2 2 0 01-2-2V5z" /></svg>
                  <span className="truncate text-sm font-medium text-slate-700">{f.name}</span>
                </button>
              ))}
            </div>
          )}

          {(data.sales_documents.length > 0 || data.cloud_documents.length > 0) && (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
              {data.cloud_documents.map((d) => (
                <div key={`c-${d.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100">
                    <span className={`text-[10px] font-bold ${d.doc_type === 'sheet' ? 'text-green-600' : 'text-primary-600'}`}>{d.doc_type === 'sheet' ? 'XLS' : 'DOC'}</span>
                  </div>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-800">{d.title}</p><p className="text-xs text-slate-400">{d.doc_type === 'sheet' ? t('common.googleSheet') : t('common.googleDoc')}</p></div>
                  {d.web_view_link && <a className="text-xs text-primary-600 hover:underline" href={d.web_view_link} target="_blank" rel="noopener noreferrer">{t('common.open')}</a>}
                </div>
              ))}
              {data.sales_documents.map((d) => (
                <div key={`s-${d.id}`} className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100"><span className="text-[10px] font-bold text-slate-500">FILE</span></div>
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium text-slate-800">{d.name}</p><p className="text-xs text-slate-400">{formatBytes(d.size)} · {d.created_at ? formatDate(d.created_at) : ''}</p></div>
                  <button type="button" onClick={() => download(d)} className="text-xs text-primary-600 hover:underline">{t('common.download')}</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
