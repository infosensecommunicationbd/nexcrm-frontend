import { useEffect, useMemo, useState } from 'react';
import { usePageTitle } from '../../contexts/PageTitleContext';
import { useTranslation } from 'react-i18next';
import { LABELS } from '../../constants/labels';
import { EmptyState, ErrorState, LoadingState, Markdown } from '../../components';
import helpService from '../../services/helpService';

/**
 * Help Center — read-only viewer for all signed-in users.
 *
 * Fixed two-pane reader: the page fills the area below the top bar and does not
 * scroll itself — the left article list and the right detail pane each scroll
 * internally. Articles arrive pre-ordered by the API (sort_order = nav order);
 * the left list is grouped by category to mirror the sidebar navigation.
 */
export default function HelpCenter({ isPublic = false }) {
  const { t } = useTranslation('support');
  usePageTitle(t('help.pageTitle'));

  // Browser-tab title for the PUBLIC Help Center (usePageTitle only feeds the
  // in-app header); restored on unmount like the Contact page does. The
  // signed-in Help Center leaves document.title to AppLayout.
  useEffect(() => {
    if (!isPublic) return undefined;
    const previous = document.title;
    document.title = t('help.documentTitle', { name: LABELS.APP_NAME });
    return () => { document.title = previous; };
  }, [isPublic, t]);

  const [articles, setArticles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [category, setCategory] = useState(null);
  const [selectedId, setSelectedId] = useState(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        setLoading(true);
        setError(null);
        const res = isPublic ? await helpService.publicList() : await helpService.list();
        if (active) setArticles(Array.isArray(res.data) ? res.data : []);
      } catch (err) {
        if (active) setError(err.message || t('help.loadFailed'));
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [isPublic]);

  // Categories in the order articles are returned (API sorts by sort_order = nav order).
  const categories = useMemo(() => {
    const seen = [];
    for (const a of articles) {
      if (!seen.includes(a.category)) seen.push(a.category);
    }
    return seen;
  }, [articles]);

  const visible = useMemo(
    () => (category ? articles.filter((a) => a.category === category) : articles),
    [articles, category]
  );

  // Group the visible articles by category (preserving nav order) for the list.
  const groups = useMemo(() => {
    const map = new Map();
    for (const a of visible) {
      if (!map.has(a.category)) map.set(a.category, []);
      map.get(a.category).push(a);
    }
    return Array.from(map, ([cat, items]) => ({ category: cat, items }));
  }, [visible]);

  // Keep a valid selection as the filter changes.
  useEffect(() => {
    if (visible.length === 0) {
      setSelectedId(null);
    } else if (!visible.some((a) => a.id === selectedId)) {
      setSelectedId(visible[0].id);
    }
  }, [visible, selectedId]);

  const selected = useMemo(
    () => articles.find((a) => a.id === selectedId) || null,
    [articles, selectedId]
  );

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2">
      {loading ? (
        <LoadingState message={t('help.loading')} />
      ) : error ? (
        <ErrorState message={error} onRetry={() => window.location.reload()} />
      ) : articles.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white">
          <EmptyState
            title={t('help.emptyTitle')}
            description={t('help.emptyDescription')}
          />
        </div>
      ) : (
        <>
          {/* Category filter chips */}
          {categories.length > 1 && (
            <div className="flex flex-shrink-0 flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setCategory(null)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  category === null
                    ? 'border-primary-300 bg-primary-50 text-primary-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {t('help.all')}
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                    category === cat
                      ? 'border-primary-300 bg-primary-50 text-primary-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {/* Two-pane reader — each pane scrolls internally */}
          <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
            {/* Article list */}
            <div className="min-h-0 max-h-72 overflow-y-auto rounded-xl border border-slate-200 bg-white lg:max-h-none lg:w-80 lg:shrink-0">
              {groups.map((group) => (
                <div key={group.category}>
                  <div className="sticky top-0 z-10 border-b border-slate-100 bg-white/95 px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400 backdrop-blur">
                    {group.category}
                  </div>
                  <ul className="divide-y divide-slate-100">
                    {group.items.map((article) => {
                      const isActive = article.id === selectedId;
                      return (
                        <li key={article.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedId(article.id)}
                            className={`w-full px-4 py-3 text-start transition-colors ${
                              isActive ? 'bg-primary-50' : 'hover:bg-slate-50'
                            }`}
                          >
                            <p
                              className={`text-sm font-medium ${
                                isActive ? 'text-primary-700' : 'text-slate-900'
                              }`}
                            >
                              {article.title}
                            </p>
                            {article.excerpt && (
                              <p className="mt-0.5 line-clamp-2 text-xs text-slate-500">
                                {article.excerpt}
                              </p>
                            )}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>

            {/* Reading pane */}
            <div className="min-h-0 flex-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-6">
              {selected ? (
                <article>
                  <p className="text-xs font-medium uppercase tracking-wide text-primary-600">
                    {selected.category}
                  </p>
                  <h2 className="mt-1 mb-4 text-xl font-bold text-slate-900">{selected.title}</h2>
                  <Markdown>{selected.body || ''}</Markdown>
                </article>
              ) : (
                <div className="py-12 text-center text-sm text-slate-500">
                  {t('help.selectArticle')}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
