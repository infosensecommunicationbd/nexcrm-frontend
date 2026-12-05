import { useTranslation } from 'react-i18next';
import i18n from '../../i18n';
/**
 * ProjectContextPage — Renders a project tab (Milestones, Activities, etc.)
 * with a project switcher in the page header.
 *
 * Flow:
 *   1. Check localStorage for the last-selected project
 *   2. If found, load that project and render the tab
 *   3. If not, show the project selector
 *   4. The user can switch projects at any time via the header switcher
 */
import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { LoadingState, ErrorState, EmptyState, Badge, BackButton, Button, Input, PageHeader } from '../../components';
import { formatDate } from '../../utils/formatters';
import { getErrorMessage } from '../../utils/apiError';
import { fetchAllPages } from '../../utils/exportCsv';
import { PROJECT_STATUS_BADGE_COLOR, PROJECT_STATUS_LABELS } from '../../constants/crmOptions';
import projectService from '../../services/projectService';
import companyService from '../../services/companyService';
import employeeService from '../../services/employeeService';

import MilestonesTab from './tabs/MilestonesTab';
import ActivityTab from './tabs/ActivityTab';
import NotesTab from './tabs/NotesTab';
import UpdatesTab from './tabs/UpdatesTab';
import TimeLogsTab from './tabs/TimeLogsTab';

const STORAGE_KEY = 'nexcrm_last_project_id';

const TAB_CONFIG = {
  milestones: { label: i18n.t('projects:milestones.title'), Component: MilestonesTab, icon: 'M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6h-8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9' },
  activities: { label: 'Activities',  Component: ActivityTab,   icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
  notes:      { label: i18n.t('projects:fields.notes'),      Component: NotesTab,      icon: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z' },
  updates:    { label: i18n.t('projects:tabs.updates'),    Component: UpdatesTab,    icon: 'M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z' },
  timelogs:   { label: i18n.t('projects:tabs.timeLogs'),  Component: TimeLogsTab,   icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
};

function formatStatus(status) {
  return PROJECT_STATUS_LABELS[status]
    || (status || '').replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
}

function getStoredProjectId() {
  try { return localStorage.getItem(STORAGE_KEY); }
  catch { return null; }
}

function storeProjectId(id) {
  try { localStorage.setItem(STORAGE_KEY, id); }
  catch { /* ignore */ }
}

function clearStoredProjectId() {
  try { localStorage.removeItem(STORAGE_KEY); }
  catch { /* ignore */ }
}

export default function ProjectContextPage({ tabKey }) {
  const { t } = useTranslation('projects');
  const navigate = useNavigate();
  const config = TAB_CONFIG[tabKey];

  const [projects, setProjects] = useState([]);
  const [projectsLoading, setProjectsLoading] = useState(true);
  const [search, setSearch] = useState('');

  const [selectedProjectId, setSelectedProjectId] = useState(getStoredProjectId);
  const [project, setProject] = useState(null);
  const [employees, setEmployees] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [projectLoading, setProjectLoading] = useState(false);
  const [projectError, setProjectError] = useState(null);

  const [dropdownOpen, setDropdownOpen] = useState(false);

  /* ── Load project list ── */
  const fetchProjects = useCallback(async () => {
    try {
      setProjectsLoading(true);
      const params = { per_page: 100 };
      if (search) params.search = search;
      const response = await projectService.getAll(params);
      setProjects(response.data?.items || []);
    } catch (e) {
      console.error('Failed to load projects', e);
      setProjects([]);
    } finally {
      setProjectsLoading(false);
    }
  }, [search]);

  useEffect(() => {
    const timer = setTimeout(fetchProjects, 200);
    return () => clearTimeout(timer);
  }, [fetchProjects]);

  /* ── Picker data (once per page, not per project switch) ──
     Assignable staff come from /crm-employees — /employees is org-admin only
     and used to 403 for sales/employee users, which (inside a Promise.all with
     the project itself) bounced them straight back to the selector. */
  useEffect(() => {
    fetchAllPages(employeeService.getCrmAssignable).then(setEmployees).catch((e) => { console.error('Failed to load assignable employees', e); });
    fetchAllPages(companyService.getAll).then(setCompanies).catch((e) => { console.error('Failed to load companies', e); });
  }, []);

  /* ── Load selected project details ── */
  const fetchProject = useCallback(async (id, { silent = false } = {}) => {
    if (!id) return;
    try {
      if (!silent) setProjectLoading(true);
      setProjectError(null);
      const projRes = await projectService.getById(id);
      setProject(projRes.data);
    } catch (err) {
      const status = err?.response?.status;
      if (status === 404 || status === 403) {
        // The remembered project is gone or no longer visible — back to the selector.
        setProject(null);
        setSelectedProjectId(null);
        clearStoredProjectId();
      } else if (!silent) {
        // Anything else (offline, server error) is retryable — keep the project selected.
        setProjectError(getErrorMessage(err, { action: 'load', entity: 'the project' }));
      }
    } finally {
      if (!silent) setProjectLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      fetchProject(selectedProjectId);
    }
  }, [selectedProjectId, fetchProject]);

  /* ── Handlers ── */
  const handleSelectProject = (proj) => {
    setSelectedProjectId(String(proj.id));
    storeProjectId(String(proj.id));
    setDropdownOpen(false);
    setSearch('');
  };

  const handleRefresh = useCallback(() => {
    if (selectedProjectId) fetchProject(selectedProjectId);
  }, [selectedProjectId, fetchProject]);

  // Background refresh after a mutation inside a tab: keeps the tab mounted
  // (no page-level spinner), so expanded rows / filters / scroll survive.
  const handleSilentRefresh = useCallback(() => {
    if (selectedProjectId) fetchProject(selectedProjectId, { silent: true });
  }, [selectedProjectId, fetchProject]);

  if (!config) return null;

  const { label, Component, icon } = config;

  /* ── No project selected → full-page selector ── */
  if (!selectedProjectId) {
    return (
      <>
        <PageHeader title={label} leftActions={<BackButton onClick={() => navigate('/projects')} label={t('projects:list.title')} />} />
        <ProjectSelector
          label={label}
          icon={icon}
          projects={projects}
          loading={projectsLoading}
          search={search}
          onSearchChange={setSearch}
          onSelect={handleSelectProject}
        />
      </>
    );
  }

  return (
    <div>
      <PageHeader
        title={label}
        description={project?.name}
        leftActions={<BackButton onClick={() => navigate('/projects')} label={t('projects:list.title')} />}
        actions={(
          <ProjectSwitcher
            project={project}
            projects={projects}
            projectsLoading={projectsLoading}
            search={search}
            onSearchChange={setSearch}
            currentId={selectedProjectId}
            isOpen={dropdownOpen}
            onToggle={() => setDropdownOpen(!dropdownOpen)}
            onSelect={handleSelectProject}
            onClose={() => { setDropdownOpen(false); setSearch(''); }}
            onViewProject={() => navigate(`/projects/${selectedProjectId}`)}
          />
        )}
      />

      {/* ── Tab content ── */}
      {projectLoading ? (
        <LoadingState message={`Loading ${label.toLowerCase()}...`} />
      ) : projectError ? (
        <ErrorState message={projectError} onRetry={handleRefresh} />
      ) : project ? (
        <Component
          project={project}
          projectId={selectedProjectId}
          employees={employees}
          companies={companies}
          onRefresh={handleRefresh}
          onSilentRefresh={handleSilentRefresh}
        />
      ) : null}
    </div>
  );
}

/* ================================================================== */
/*  Project Switcher — pill button with dropdown                       */
/* ================================================================== */

function ProjectSwitcher({
  project, projects, projectsLoading, search, onSearchChange,
  currentId, isOpen, onToggle, onSelect, onClose, onViewProject,
}) {
  const { t } = useTranslation('projects');
  const containerRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e) => { if (e.key === 'Escape') onClose(); };
    const handleClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) onClose();
    };
    document.addEventListener('keydown', handleEsc);
    document.addEventListener('mousedown', handleClick);
    return () => {
      document.removeEventListener('keydown', handleEsc);
      document.removeEventListener('mousedown', handleClick);
    };
  }, [isOpen, onClose]);

  return (
    <div ref={containerRef} className="relative">
      {/* Compact switcher — project name + status + chevron */}
      <button
        type="button"
        onClick={onToggle}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className={`inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-sm shadow-sm transition-colors hover:border-slate-300 ${
          isOpen ? 'bg-slate-50' : ''
        }`}
      >
        <span className="max-w-[220px] truncate font-medium text-slate-700">
          {project ? project.name : 'Select Project'}
        </span>

        {project && (
          <Badge color={PROJECT_STATUS_BADGE_COLOR[project.status] || 'gray'}>
            {formatStatus(project.status)}
          </Badge>
        )}

        <svg className={`h-3.5 w-3.5 flex-shrink-0 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute end-0 top-full z-50 mt-1.5 w-80 max-w-[calc(100vw-1rem)] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
          {/* Search */}
          <div className="border-b border-slate-100 p-2">
            <Input
              id="project-switcher-search"
              type="search"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t('projects:list.searchPlaceholder')}
              aria-label={t('projects:list.search')}
              autoFocus
            />
          </div>

          {/* Project list */}
          <div className="max-h-72 overflow-y-auto py-1" role="listbox">
            {projectsLoading ? (
              <LoadingState message={t('common:actions.loading')} className="py-8" spinnerClassName="h-8 w-8" />
            ) : projects.length === 0 ? (
              <div className="p-4 text-center text-sm text-slate-500">{t('projects:list.noProjects')}</div>
            ) : (
              projects.map((proj) => {
                const isCurrent = String(proj.id) === String(currentId);
                return (
                  <button
                    key={proj.id}
                    type="button"
                    role="option"
                    aria-selected={isCurrent}
                    onClick={() => onSelect(proj)}
                    className={`flex w-full items-center gap-3 px-3 py-2 text-start text-sm transition-colors ${
                      isCurrent
                        ? 'bg-primary-50 text-primary-700'
                        : 'text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {/* Avatar */}
                    <span className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md text-xs font-bold text-white ${
                      isCurrent ? 'bg-primary-600' : 'bg-slate-400'
                    }`}>
                      {proj.name.charAt(0).toUpperCase()}
                    </span>

                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{proj.name}</div>
                      {proj.company?.name && (
                        <div className="truncate text-xs text-slate-400">{proj.company.name}</div>
                      )}
                    </div>

                    <Badge color={PROJECT_STATUS_BADGE_COLOR[proj.status] || 'gray'}>
                      {formatStatus(proj.status)}
                    </Badge>

                    {isCurrent && (
                      <svg className="h-4 w-4 flex-shrink-0 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </button>
                );
              })
            )}
          </div>

          {/* Footer — view full project */}
          {project && (
            <div className="border-t border-slate-100 p-1.5">
              <Button variant="ghost" size="sm" className="w-full" onClick={() => { onClose(); onViewProject(); }}>
                <svg className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>{t('projects:details.openFullProject')}</Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ================================================================== */
/*  Full-page project selector (shown when no project is selected)     */
/* ================================================================== */

function ProjectSelector({ label, icon, projects, loading, search, onSearchChange, onSelect }) {
  const { t } = useTranslation('projects');
  return (
    <div className="mx-auto max-w-2xl py-6">
      {/* Header — mirrors EmptyState's icon badge + title sizing */}
      <div className="mb-4 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-50 ring-1 ring-slate-200/80">
          <svg className="h-6 w-6 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
            <path strokeLinecap="round" strokeLinejoin="round" d={icon} />
          </svg>
        </div>
        <h2 className="text-base font-semibold text-slate-800 md:text-sm">{t('projects:details.selectProject')}</h2>
        <p className="mt-1 text-sm text-slate-500 md:text-xs">
          Choose a project to view its {label.toLowerCase()}
        </p>
      </div>

      {/* Search */}
      <div className="mb-3">
        <Input
          id="project-selector-search"
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t('projects:list.searchPlaceholder')}
          aria-label={t('projects:list.search')}
          autoFocus
        />
      </div>

      {/* Project list */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        {loading ? (
          <LoadingState message={t('projects:loading.projects')} className="py-8" spinnerClassName="h-8 w-8" />
        ) : projects.length === 0 ? (
          <EmptyState
            title={search ? 'No Projects Match Your Search' : 'No Projects Yet'}
            description={search ? 'Try a different name.' : 'Create a project first, then come back to see its ' + label.toLowerCase() + '.'}
            icon={icon}
          />
        ) : (
          <div className="max-h-[420px] divide-y divide-slate-100 overflow-y-auto">
            {projects.map((proj) => (
              <button
                key={proj.id}
                type="button"
                onClick={() => onSelect(proj)}
                className="flex w-full items-center gap-3 px-3 py-2.5 text-start transition-colors hover:bg-slate-50"
              >
                <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-primary-600 text-sm font-bold text-white">
                  {proj.name.charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium text-slate-900">{proj.name}</div>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-500">
                    {proj.company?.name && <span>{proj.company.name}</span>}
                    {proj.company?.name && proj.due_date && <span>·</span>}
                    {proj.due_date && <span>Due {formatDate(proj.due_date)}</span>}
                  </div>
                </div>
                <Badge color={PROJECT_STATUS_BADGE_COLOR[proj.status] || 'gray'}>
                  {formatStatus(proj.status)}
                </Badge>
                <svg className="h-4 w-4 flex-shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
