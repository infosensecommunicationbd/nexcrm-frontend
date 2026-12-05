import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import documentsService from '../../services/documentsService';
import LoadingState from '../../components/ui/LoadingState';
import { useTranslation } from 'react-i18next';

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${n} B`;
}

export default function PublicDocumentView() {
  const { t } = useTranslation('admin');
  const { t: tc } = useTranslation('common');
  const { token } = useParams();
  const [doc, setDoc] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        const res = await documentsService.getPublic(token);
        if (active) setDoc(res.data);
      } catch (err) {
        if (active) setError(err.response?.data?.message || t('public.document.unavailableFallback'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [token]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-sm">
        {loading ? (
          <LoadingState message={t('shared.loading')} className="py-12" spinnerClassName="h-8 w-8" />
        ) : error ? (
          <>
            <h1 className="text-lg font-semibold text-slate-900">{t('public.unavailable')}</h1>
            <p className="mt-2 text-sm text-slate-500">{error}</p>
          </>
        ) : (
          <>
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50">
              <svg className="h-7 w-7 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8zM14 2v6h6" />
              </svg>
            </div>
            <h1 className="truncate text-lg font-semibold text-slate-900" title={doc.name}>{doc.name}</h1>
            <p className="mt-1 text-sm text-slate-500">{doc.mime_type || t('public.document.documentFallback')} · {formatBytes(doc.size)}</p>
            {doc.description ? <p className="mt-3 text-sm text-slate-600">{doc.description}</p> : null}
            <a href={doc.download_url}
              className="mt-5 inline-block rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-700">
              {tc('actions.download')}
            </a>
          </>
        )}
        <p className="mt-6 text-xs text-slate-400">{t('public.poweredBy')}</p>
      </div>
    </div>
  );
}
