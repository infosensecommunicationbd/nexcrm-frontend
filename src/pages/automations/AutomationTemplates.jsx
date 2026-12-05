import { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { Button, BackButton, Card, Badge, Input, PageHeader, LoadingState, ErrorState, EmptyState } from '../../components';
import { LABELS } from '../../constants/labels';
import automationService from '../../services/automationService';
import { CATEGORY_COLORS, ACTION_TYPES, formatLabel, categoryLabel } from './automationConstants';
import { getErrorMessage } from '../../utils/apiError';


export default function AutomationTemplates() {
  const { t } = useTranslation('automations');
  const CATEGORY_TABS = [
    { key: '', label: t('templates.all') },
    { key: 'crm', label: t('categories.crm') },
    { key: 'projects', label: t('categories.projects') },
    { key: 'tasks', label: t('categories.tasks') },
    { key: 'support', label: t('categories.support') },
    { key: 'hr', label: t('categories.hr') },
    { key: 'finance', label: t('categories.finance') },
    { key: 'marketing', label: t('categories.marketing') },
    { key: 'scheduled', label: t('categories.scheduled') },
  ];
  const HOW_IT_WORKS = [
    { step: '1', title: t('templates.step1Title'), body: t('templates.step1Body') },
    { step: '2', title: t('templates.step2Title'), body: t('templates.step2Body') },
    { step: '3', title: t('templates.step3Title'), body: t('templates.step3Body') },
  ];
  const navigate = useNavigate();
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeCategory, setActiveCategory] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const load = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await automationService.getTemplates();
      setTemplates(response.data || []);
    } catch (err) {
      setError(getErrorMessage(err, { action: 'load', entity: 'templates' }));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const countsByCategory = useMemo(() => {
    const map = { '': templates.length };
    templates.forEach((t) => {
      const k = t.category || 'other';
      map[k] = (map[k] || 0) + 1;
    });
    return map;
  }, [templates]);

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return templates.filter((t) => {
      if (activeCategory && t.category !== activeCategory) return false;
      if (!q) return true;
      const hay = [t.name, t.description, t.trigger_event, t.category]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [templates, activeCategory, searchQuery]);

  // Open the SAME visual builder as "Add New", pre-seeded with the template (unsaved).
  const handleUseTemplate = (template) => {
    navigate('/automation/new', { state: { template } });
  };

  if (loading) return <LoadingState message={t('templates.loading')} />;
  if (error) return <ErrorState message={error} onRetry={load} />;

  return (
    <div className="mx-auto max-w-6xl pb-8">
      <PageHeader
        title={t('templates.title')}
        leftActions={<BackButton onClick={() => navigate('/automation')} label={LABELS.AUTOMATIONS || 'Automations'} />}
        actions={(
          <Button size="sm" variant="secondary" onClick={() => navigate('/automation/new')}>
            {t('templates.startFromScratch')}
          </Button>
        )}
      />

      <p className="mt-1 max-w-2xl text-sm text-slate-500">
        {t('templates.intro')}
      </p>

      {/* How it works */}
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        {HOW_IT_WORKS.map((item) => (
          <div
            key={item.step}
            className="flex gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-sm"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary-600 text-xs font-bold text-white">
              {item.step}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-800">{item.title}</p>
              <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{item.body}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Search + filters */}
      <div className="mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full max-w-sm">
          <Input
            id="tpl-search"
            placeholder={t('templates.searchPlaceholder')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <p className="text-xs text-slate-400">
          {t('templates.count', { count: filteredTemplates.length })}
          {activeCategory ? ` ${t('templates.inCategory', { category: categoryLabel(activeCategory) })}` : ''}
        </p>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {CATEGORY_TABS.map((tab) => {
          const count = tab.key === '' ? countsByCategory[''] : (countsByCategory[tab.key] || 0);
          if (tab.key && count === 0) return null;
          const active = activeCategory === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveCategory(tab.key)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                active
                  ? 'bg-primary-600 text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
              }`}
            >
              {tab.label}
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                  active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {filteredTemplates.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title={t('templates.noMatchTitle')}
            description={
              searchQuery || activeCategory
                ? t('templates.noMatchFiltered')
                : t('templates.noMatchEmpty')
            }
            action={(
              <div className="flex flex-wrap justify-center gap-2">
                {(searchQuery || activeCategory) && (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveCategory('');
                    }}
                  >
                    {t('templates.clearFilters')}
                  </Button>
                )}
                <Button size="sm" onClick={() => navigate('/automation/new')}>
                  {t('templates.startFromScratch')}
                </Button>
              </div>
            )}
          />
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filteredTemplates.map((template) => {
            const actions = template.default_actions || [];
            const actionLabels = actions.map((a) => ACTION_TYPES.find((x) => x.value === a.type)?.label || formatLabel(a.type));
            return (
              <Card
                key={template.id}
                className="group flex flex-col !p-0 overflow-hidden transition-shadow hover:shadow-md"
              >
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 px-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
                      <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z" />
                      </svg>
                    </div>
                    <div className="min-w-0">
                      <h4 className="truncate text-sm font-semibold text-slate-900">{template.name}</h4>
                      <Badge color={CATEGORY_COLORS[template.category] || 'gray'}>
                        {categoryLabel(template.category)}
                      </Badge>
                    </div>
                  </div>
                </div>

                <div className="flex flex-1 flex-col px-3 py-2.5">
                  <p className="mb-3 line-clamp-2 text-xs leading-relaxed text-slate-500">
                    {template.description || t('templates.fallbackDescription')}
                  </p>

                  {/* When → Then story */}
                  <div className="mb-3 space-y-1.5 rounded-lg border border-slate-100 bg-slate-50/80 px-2.5 py-2">
                    <div className="flex items-start gap-2">
                      <span className="mt-0.5 shrink-0 rounded bg-primary-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary-700">
                        {t('templates.when')}
                      </span>
                      <span className="text-xs font-medium text-slate-700">
                        {formatLabel(template.trigger_event)}
                      </span>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="mt-0.5 shrink-0 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                        {t('templates.then')}
                      </span>
                      <div className="min-w-0 flex-1">
                        {actionLabels.length === 0 ? (
                          <span className="text-xs text-slate-400">{t('templates.configureActions')}</span>
                        ) : (
                          <div className="flex flex-wrap gap-1">
                            {actionLabels.slice(0, 3).map((label, i) => (
                              <span
                                key={i}
                                className="rounded-md bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-600 ring-1 ring-slate-200/80"
                              >
                                {label}
                              </span>
                            ))}
                            {actionLabels.length > 3 ? (
                              <span className="text-[11px] text-slate-400">{t('templates.more', { count: actionLabels.length - 3 })}</span>
                            ) : null}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                    <button
                      type="button"
                      onClick={() => handleUseTemplate(template)}
                      className="text-xs font-medium text-slate-400 transition-colors hover:text-primary-600"
                    >
                      {t('templates.openInBuilder')}
                    </button>
                    <Button size="sm" onClick={() => handleUseTemplate(template)}>
                      {t('templates.useTemplate')}
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
