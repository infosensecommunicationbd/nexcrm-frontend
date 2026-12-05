import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RecordsView, Button, Input, Select, Modal, Checkbox, Textarea } from '../../../components';
import DynamicFormFields from '../../../components/custom-fields/DynamicFormFields';
import useSystemFieldConfig from '../../../components/custom-fields/useSystemFieldConfig';
import ConfirmDialog, { useConfirm } from '../../../components/ui/ConfirmDialog';
import { useTranslation } from 'react-i18next';
import hrService from '../../../services/hrService';
import useBulkRecordActions from '../../../hooks/useBulkRecordActions';
import useDebouncedValue from '../../../hooks/useDebouncedValue';
import { buildNamedOptions } from '../../../utils/dropdownOptions';
import { formatDate } from '../../../utils/formatters';
import { useToast } from '../../../components/ui/Toast';
import { getErrorMessage, getFieldErrors } from '../../../utils/apiError';

// repeat_end / repeat_count are form-only helpers; the API stores `recurs_until`.
const initialForm = { name: '', date: '', end_date: '', description: '', is_recurring: false, recurs_until: '', repeat_end: 'never', repeat_count: 3, scope: 'company', department_id: '', custom_fields: {} };

// Table page size; the calendar view asks for a whole year at once instead.
const PAGE_SIZE = 25;
const CALENDAR_PAGE_SIZE = 500;

const MARK_DAY_OPTIONS = [
  { key: 'mon', labelKey: 'weekdays.monday' },
  { key: 'tue', labelKey: 'weekdays.tuesday' },
  { key: 'wed', labelKey: 'weekdays.wednesday' },
  { key: 'thu', labelKey: 'weekdays.thursday' },
  { key: 'fri', labelKey: 'weekdays.friday' },
  { key: 'sat', labelKey: 'weekdays.saturday' },
  { key: 'sun', labelKey: 'weekdays.sunday' },
];

const scopeFilterOptions = (t) => [
  { value: '', label: t('holidays.allScopes') },
  { value: 'company', label: t('holidays.companyWide') },
  { value: 'department', label: t('holidays.departmentOnly') },
];

const periodFilterOptions = (t) => [
  { value: '', label: t('holidays.selectedYears') },
  { value: 'upcoming', label: t('holidays.upcomingOnly') },
];

const recurringFilterOptions = (t) => [
  { value: '', label: t('status.all') },
  { value: '1', label: t('holidays.repeatsYearly') },
  { value: '0', label: t('holidays.oneOff') },
];

// Recurrence controls on the form. The API stores one value — `recurs_until`,
// the last date a yearly repeat may start (null = forever); "After N
// occurrences" is turned into that date before saving.
const repeatOptions = (t) => [
  { value: 'none', label: t('holidays.doesNotRepeat') },
  { value: 'yearly', label: t('holidays.everyYear') },
];
const repeatEndOptions = (t) => [
  { value: 'never', label: t('holidays.neverForever') },
  { value: 'on', label: t('holidays.onADate') },
  { value: 'after', label: t('holidays.afterOccurrences') },
];
// Same month/day N years later (Feb 29 → Feb 28 in a non-leap year), as YYYY-MM-DD.
const addYearsClamped = (ymd, years) => {
  const [y, m, d] = String(ymd).split('-').map(Number);
  if (!y || !m || !d) return null;
  const lastDay = new Date(y + years, m, 0).getDate();
  return `${y + years}-${String(m).padStart(2, '0')}-${String(Math.min(d, lastDay)).padStart(2, '0')}`;
};
const resolveRecursUntil = (form) => {
  if (!form.is_recurring || !form.date) return null;
  if (form.repeat_end === 'on') return form.recurs_until || null;
  if (form.repeat_end === 'after') return addYearsClamped(form.date, Math.max(1, Number(form.repeat_count) || 1) - 1);
  return null;
};

// The quick-filter chips are multi-select: a string value comes back as a
// comma list ("2026,2027") and an array when the toolbar clears it. Normalise
// both into sorted four-digit years.
const parseYears = (value) => {
  const raw = Array.isArray(value) ? value.join(',') : String(value ?? '');
  return [...new Set(raw.split(',').map((v) => v.trim()).filter((v) => /^\d{4}$/.test(v)).map(Number))].sort((a, b) => a - b);
};
// Single-choice filters that arrive as a comma list: one tick = that value,
// several ticks = "all" (no filter).
const singleChoice = (value) => {
  const parts = (Array.isArray(value) ? value : String(value ?? '').split(',')).map((v) => String(v).trim()).filter(Boolean);
  return parts.length === 1 ? parts[0] : '';
};

// Demo CSV shown + offered for download in the Import dialog, so users see the
// exact format. name + date are required; everything else is optional.
const SAMPLE_HOLIDAY_CSV = [
  'name,date,end_date,description,is_recurring,repeat_until,scope,department',
  "New Year's Day,2026-01-01,,Public holiday,yes,,company,",
  'Eid Holidays,2026-03-20,2026-03-22,Three-day Eid break,no,,company,',
  'Company Foundation Day,2026-07-15,,Founders day,yes,2030-07-15,company,',
  'Engineering Offsite,2026-09-10,,Team offsite,no,,department,Engineering',
].join('\r\n');

export default function HolidayList() {
  const { t } = useTranslation('hrTime');
  const { t: tc } = useTranslation('common');
  const now = new Date();
  const [holidays, setHolidays] = useState([]);
  const [summary, setSummary] = useState(null); // whole-selection counts from the API
  const [availableYears, setAvailableYears] = useState([]); // years that have holidays (from the API)
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [search, setSearch] = useState('');
  const [filterValues, setFilterValues] = useState({ year: String(now.getFullYear()), period: '', scope: '', department_id: '', recurring: '' });
  const [sortBy, setSortBy] = useState('date');
  const [sortOrder, setSortOrder] = useState('asc');
  const [pagination, setPagination] = useState({ current_page: 1, last_page: 1, per_page: PAGE_SIZE, total: 0 });
  const [viewMode, setViewMode] = useState('table');
  const [showModal, setShowModal] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const toast = useToast();
  const [confirm, ConfirmDialogEl] = useConfirm();
  const [selectedRows, setSelectedRows] = useState([]);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [formErrors, setFormErrors] = useState({});
  const sys = useSystemFieldConfig('holiday', ['name', 'date']);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [markingDefaults, setMarkingDefaults] = useState(false);
  const [showMarkModal, setShowMarkModal] = useState(false);
  const [markDays, setMarkDays] = useState({ mon: false, tue: false, wed: false, thu: false, fri: false, sat: false, sun: false });
  const [markOccasion, setMarkOccasion] = useState('');
  const [markYear, setMarkYear] = useState(String(now.getFullYear()));
  const [markError, setMarkError] = useState('');
  const [showMarkConfirm, setShowMarkConfirm] = useState(false);
  // Bulk import (CSV file / Google Sheet link / pasted rows)
  const [showImport, setShowImport] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importSheetUrl, setImportSheetUrl] = useState('');
  const [importContent, setImportContent] = useState('');
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState(null);
  const [importError, setImportError] = useState('');
  // Add/Import unified modal: which tab is active when creating a holiday.
  const [createTab, setCreateTab] = useState('manual'); // 'manual' | 'import'
  // Auto-import official public holidays by country (Nager.Date)
  const [countryOptions, setCountryOptions] = useState([]);
  const [countriesLoading, setCountriesLoading] = useState(false);
  // Suggested ISO country (from the org's saved choice / timezone) used to
  // pre-select the picker the first time; the HR admin can still change it.
  const [suggestedCountry, setSuggestedCountry] = useState('');
  const [importCountry, setImportCountry] = useState('');
  const [importCountryYear, setImportCountryYear] = useState(now.getFullYear());
  const [countryImporting, setCountryImporting] = useState(false);
  const [countryResult, setCountryResult] = useState(null);
  const [countryError, setCountryError] = useState('');
  const [importStep, setImportStep] = useState('form');   // form | review | result
  const [previewRows, setPreviewRows] = useState([]);
  const [importScope, setImportScope] = useState('company');
  const [importDeptId, setImportDeptId] = useState('');

  // Debounce the search box so typing fires one request per pause, not per keystroke.
  const debouncedSearch = useDebouncedValue(search, 400);
  // Monotonic request id so a slow earlier response can't overwrite a newer one.
  const reqIdRef = useRef(0);

  const selectedYears = useMemo(() => parseYears(filterValues.year), [filterValues.year]);
  // The first selected year drives the year-bound tools (Mark Default, import default).
  const primaryYear = selectedYears[0] || now.getFullYear();

  const buildParams = useCallback((page, perPage) => {
    const params = { page, per_page: perPage, sort_by: sortBy || 'date', sort_order: sortOrder || 'asc' };
    if (debouncedSearch) params.search = debouncedSearch;
    // Every selected year is sent ("2026,2027") — the API lists all of them,
    // projecting recurring holidays onto each year.
    if (selectedYears.length) params.year = selectedYears.join(',');
    if (singleChoice(filterValues.period) === 'upcoming') params.upcoming = 1;
    const scope = singleChoice(filterValues.scope);
    if (scope) params.scope = scope;
    const deptIds = (Array.isArray(filterValues.department_id) ? filterValues.department_id : String(filterValues.department_id ?? '').split(','))
      .map((v) => String(v).trim()).filter(Boolean);
    if (deptIds.length) params.department_id = deptIds.join(',');
    const recurring = singleChoice(filterValues.recurring);
    if (recurring !== '') params.recurring = recurring;
    return params;
  }, [debouncedSearch, selectedYears, filterValues.period, filterValues.scope, filterValues.department_id, filterValues.recurring, sortBy, sortOrder]);

  const fetchHolidays = useCallback(async (page = 1, perPage = pagination.per_page) => {
    const myReq = ++reqIdRef.current;
    try {
      setLoading(true);
      setError(null);
      // The calendar view places a whole year at once, so it loads every
      // occurrence of the selected years in one go instead of one page.
      const calendar = viewMode === 'calendar';
      const res = await hrService.getHolidays(buildParams(calendar ? 1 : page, calendar ? CALENDAR_PAGE_SIZE : perPage));
      if (myReq !== reqIdRef.current) return; // superseded by a newer fetch
      setHolidays(res.data?.items || []);
      setSummary(res.data?.summary || null);
      setAvailableYears(res.data?.years || []);
      if (res.data?.pagination) {
        setPagination(calendar ? { ...res.data.pagination, per_page: perPage } : res.data.pagination);
      }
    } catch (err) {
      if (myReq !== reqIdRef.current) return;
      setError(getErrorMessage(err, { action: 'load', entity: 'holidays' }));
    } finally {
      if (myReq === reqIdRef.current) setLoading(false);
    }
  }, [buildParams, pagination.per_page, viewMode]);

  useEffect(() => {
    hrService.getDepartments({ per_page: 100 }).then((res) => setDepartments(res.data?.items || [])).catch((e) => { console.error('Failed to load departments', e); });
  }, []);

  // Records fetch: search is already debounced via debouncedSearch; filters,
  // sort, page size and the view mode all re-run it from page 1.
  useEffect(() => { fetchHolidays(1); }, [fetchHolidays]);

  const refresh = () => fetchHolidays(pagination.current_page);

  // Reset the import sub-flow to its starting (form) step. Called when opening a
  // fresh add so a prior import's preview/result never leaks into a new add.
  const resetImportState = () => {
    setImportStep('form');
    setPreviewRows([]);
    setImportScope('company');
    setImportDeptId('');
    setCountryResult(null);
    setCountryError('');
    setImportCountry(suggestedCountry || '');
    setImportCountryYear(primaryYear);
  };

  // Lazy-load the country list once (idempotent) and pre-select the suggested
  // country. Tolerates both the {items, suggested} and legacy plain-array shapes.
  const loadCountriesForImport = async () => {
    if (countryOptions.length > 0 || countriesLoading) return;
    setCountriesLoading(true);
    try {
      const res = await hrService.getHolidayCountries();
      const data = res.data || {};
      const list = Array.isArray(data) ? data : (data.items || []);
      const suggested = Array.isArray(data) ? '' : (data.suggested || '');
      setCountryOptions(list.map((c) => ({ value: c.code, label: c.name })));
      if (suggested) {
        setSuggestedCountry(suggested);
        setImportCountry((prev) => prev || suggested);
      }
    } catch (err) {
      setCountryError(getErrorMessage(err, { action: 'load', entity: 'countries', fallback: t('holidays.couldNotLoadCountries') }));
    } finally {
      setCountriesLoading(false);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm(initialForm);
    setFormErrors({});
    setCreateTab('manual');
    resetImportState();
    setShowModal(true);
  };

  // Open the create modal when arrived via Quick Add (+ → Holiday), which
  // navigates here with ?action=create; strip the flag so a refresh won't reopen it.
  useEffect(() => {
    if (searchParams.get('action') === 'create') {
      openCreate();
      const next = new URLSearchParams(searchParams);
      next.delete('action');
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const openEdit = (holiday) => {
    setEditing(holiday);
    // A row may be this year's projection of a recurring holiday; the form
    // edits the rule, so it shows the stored (source) dates.
    setForm({
      name: holiday.name,
      date: holiday.source_date || holiday.date,
      end_date: holiday.source_end_date || (holiday.is_projected ? '' : holiday.end_date) || '',
      description: holiday.description || '', is_recurring: holiday.is_recurring,
      recurs_until: holiday.recurs_until || '', repeat_end: holiday.recurs_until ? 'on' : 'never', repeat_count: 3,
      scope: holiday.scope || 'company', department_id: holiday.department_id || '',
      custom_fields: holiday.custom_fields || {},
    });
    setFormErrors({});
    setShowModal(true);
  };

  const handleSave = async () => {
    const errs = { ...sys.missingRequired(form) };
    if (!form.name.trim()) errs.name = t('status.required');
    if (!form.date) errs.date = t('status.required');
    if (form.end_date && form.end_date < form.date) errs.end_date = t('holidays.endBeforeStart');
    if (form.scope === 'department' && !form.department_id) errs.department_id = t('holidays.pickDepartment');
    if (form.is_recurring && form.repeat_end === 'on' && !form.recurs_until) errs.recurs_until = t('holidays.pickRepeatEnd');
    if (form.is_recurring && form.repeat_end === 'on' && form.recurs_until && form.date && form.recurs_until < form.date) errs.recurs_until = t('holidays.repeatEndBeforeFirst');
    if (Object.keys(errs).length) { setFormErrors(errs); return; }
    setSaving(true);
    try {
      // repeat_end / repeat_count are form-only; the API stores one `recurs_until` date.
      const fields = { ...form };
      delete fields.repeat_end;
      delete fields.repeat_count;
      const payload = { ...fields, end_date: form.end_date || null, department_id: form.department_id || null, recurs_until: resolveRecursUntil(form) };
      if (editing) { await hrService.updateHoliday(editing.id, payload); toast.success(t('holidays.updated')); }
      else { await hrService.createHoliday(payload); toast.success(t('holidays.created')); }
      setShowModal(false);
      refresh();
    } catch (err) {
      const fieldErrors = getFieldErrors(err);
      setFormErrors({ ...(Object.keys(fieldErrors).length ? {} : { name: getErrorMessage(err, { action: 'save', entity: 'holiday' }) }), ...fieldErrors });
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    try {
      await hrService.deleteHoliday(deleteTarget.id);
      setShowDeleteModal(false);
      setDeleteTarget(null);
      toast.success(t('holidays.deleted'));
      refresh();
    } catch (err) { setError(getErrorMessage(err, { action: 'delete', entity: 'holiday' })); }
  };

  const openImport = () => {
    setImportFile(null);
    setImportSheetUrl('');
    setImportContent('');
    setImportResult(null);
    setImportError('');
    setShowImport(true);
  };

  const downloadSampleCsv = () => {
    const blob = new Blob(['﻿' + SAMPLE_HOLIDAY_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'holidays-sample.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleImport = async () => {
    if (!importFile && !importSheetUrl.trim() && !importContent.trim()) {
      setImportError(t('holidays.importInstructions'));
      return;
    }
    setImporting(true);
    setImportError('');
    setImportResult(null);
    try {
      const res = await hrService.importHolidays({
        file: importFile || undefined,
        sheetUrl: importSheetUrl.trim() || undefined,
        content: importContent.trim() || undefined,
      });
      setImportResult(res.data || {});
      refresh();
    } catch (err) {
      setImportError(getErrorMessage(err, { action: 'update', entity: 'holidays', fallback: t('holidays.importFailed') }));
    } finally {
      setImporting(false);
    }
  };

  // ⋮ menu shortcut: open the unified Add modal straight on the Import tab.
  const openCountryImport = () => {
    openCreate();
    setCreateTab('import');
    loadCountriesForImport();
  };

  // Switch the unified modal's active tab; loads countries on first Import open.
  const switchCreateTab = (tab) => {
    setCreateTab(tab);
    if (tab === 'import') loadCountriesForImport();
  };

  // Step 1 → fetch the country/year holidays (without saving) for review.
  const handlePreview = async () => {
    if (!importCountry) { setCountryError(t('holidays.pickCountry')); return; }
    const yr = Number(importCountryYear);
    if (!yr || yr < 2000 || yr > 2100) { setCountryError(t('holidays.validYear')); return; }
    setCountryImporting(true);
    setCountryError('');
    try {
      const res = await hrService.previewPublicHolidays({ country_code: importCountry, year: yr });
      const rows = (res.data?.holidays || []).map((h) => ({ ...h, include: !h.exists }));
      if (rows.length === 0) { setCountryError(t('holidays.noPublicFound')); return; }
      setPreviewRows(rows);
      setImportStep('review');
    } catch (err) {
      setCountryError(getErrorMessage(err, { action: 'load', entity: 'holidays', fallback: t('holidays.couldNotLoadHolidays') }));
    } finally {
      setCountryImporting(false);
    }
  };

  const updatePreviewRow = (idx, patch) => setPreviewRows((rows) => rows.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  // "Select all" only picks rows not already in the org (existing ones are skipped
  // server-side anyway); "Clear" deselects everything.
  const setAllIncluded = (val) => setPreviewRows((rows) => rows.map((r) => ({ ...r, include: val ? !r.exists : false })));
  const setAllRecurring = (val) => setPreviewRows((rows) => rows.map((r) => ({ ...r, is_recurring: val })));

  // Step 2 → import only the chosen (customized) rows with the chosen scope.
  const handleCountryImport = async () => {
    const chosen = previewRows.filter((r) => r.include && r.name.trim());
    if (chosen.length === 0) { setCountryError(t('holidays.selectAtLeastOne')); return; }
    if (importScope === 'department' && !importDeptId) { setCountryError(t('holidays.pickDepartmentScope')); return; }
    setCountryImporting(true);
    setCountryError('');
    try {
      const res = await hrService.autoImportHolidays({
        country_code: importCountry,
        year: Number(importCountryYear),
        scope: importScope,
        department_id: importScope === 'department' ? Number(importDeptId) : null,
        holidays: chosen.map((r) => ({
          name: r.name.trim(),
          date: r.date,
          end_date: r.end_date || null,
          is_recurring: !!r.is_recurring,
          description: r.description || null,
        })),
      });
      setCountryResult(res.data || {});
      setImportStep('result');
      // Jump the list to the imported year if it isn't on screen.
      const yr = String(importCountryYear);
      if (!selectedYears.includes(Number(yr))) {
        setFilterValues((prev) => ({ ...prev, year: [...selectedYears.map(String), yr].join(',') }));
      } else {
        refresh();
      }
    } catch (err) {
      setCountryError(getErrorMessage(err, { action: 'update', entity: 'holidays', fallback: t('holidays.importFailed') }));
    } finally {
      setCountryImporting(false);
    }
  };

  const openMarkModal = () => {
    setMarkDays({ mon: false, tue: false, wed: false, thu: false, fri: false, sat: false, sun: false });
    setMarkOccasion('');
    setMarkYear(String(primaryYear));
    setMarkError('');
    setShowMarkModal(true);
  };

  const toggleMarkDay = (key) => {
    setMarkDays((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Map our weekday keys to JS getDay() values (Sunday=0)
  const WEEKDAY_TO_DOW = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

  const handleSaveMarkDefaults = () => {
    const anySelected = Object.values(markDays).some(Boolean);
    if (!anySelected) {
      setMarkError(t('holidays.pickWeekday'));
      return;
    }
    if (!markOccasion.trim()) {
      setMarkError(t('holidays.enterOccasion'));
      return;
    }
    setMarkError('');
    setShowMarkConfirm(true);
  };

  // Pull EVERY holiday for the year (paging past per_page) so the duplicate
  // check below sees the full set — not just the first loaded page.
  const fetchAllYearHolidayKeys = async (year) => {
    const keys = new Set();
    let page = 1;
    let lastPage = 1;
    do {
      // eslint-disable-next-line no-await-in-loop
      const res = await hrService.getHolidays({ year, per_page: CALENDAR_PAGE_SIZE, page });
      (res.data?.items || []).forEach((h) => keys.add(`${h.name}|${h.date}`));
      const pg = res.data?.pagination;
      lastPage = pg?.last_page || 1;
      page += 1;
    } while (page <= lastPage);
    return keys;
  };

  const handleConfirmMarkDefaults = async () => {
    if (markingDefaults) return;
    const selectedDows = Object.entries(markDays)
      .filter(([, on]) => on)
      .map(([key]) => WEEKDAY_TO_DOW[key]);
    if (selectedDows.length === 0) {
      setShowMarkConfirm(false);
      return;
    }
    const year = Number(markYear) || primaryYear;
    setMarkingDefaults(true);
    setMarkError('');
    try {
      const occasion = markOccasion.trim();
      const dowSet = new Set(selectedDows);
      // Match on a stable key (occasion|date) against the FULL year so
      // pre-existing holidays are never duplicated.
      const existingKeys = await fetchAllYearHolidayKeys(year);

      // Walk every day of the chosen year and create a holiday on each
      // matching weekday, skipping any that already exist.
      const firstDay = new Date(year, 0, 1);
      const lastDay = new Date(year, 11, 31);
      const dates = [];
      for (let d = new Date(firstDay); d <= lastDay; d.setDate(d.getDate() + 1)) {
        if (dowSet.has(d.getDay())) {
          const yyyy = d.getFullYear();
          const mm = String(d.getMonth() + 1).padStart(2, '0');
          const dd = String(d.getDate()).padStart(2, '0');
          dates.push(`${yyyy}-${mm}-${dd}`);
        }
      }

      let created = 0;
      let skipped = 0;
      let failed = 0;
      for (const date of dates) {
        if (existingKeys.has(`${occasion}|${date}`)) { skipped += 1; continue; }
        try {
          // eslint-disable-next-line no-await-in-loop
          await hrService.createHoliday({
            name: occasion,
            date,
            description: occasion,
            is_recurring: false,
            scope: 'company',
            department_id: null,
          });
          created += 1;
          existingKeys.add(`${occasion}|${date}`);
        } catch (_) {
          failed += 1;
        }
      }

      setShowMarkConfirm(false);
      if (failed > 0) {
        // Keep the modal open and report the partial failure rather than
        // silently swallowing it.
        setMarkError(t('holidays.importResult', { created, skipped, failed }));
      } else {
        setShowMarkModal(false);
        toast.success(t(created === 1 ? 'holidays.markedDays_one' : 'holidays.markedDays_other', { created, year, occasion, skippedSuffix: skipped ? ` (${skipped})` : '' }));
      }
      if (!selectedYears.includes(year)) {
        setFilterValues((prev) => ({ ...prev, year: [...selectedYears.map(String), String(year)].join(',') }));
      } else {
        refresh();
      }
    } finally {
      setMarkingDefaults(false);
    }
  };

  const columns = [
    // Plain name — the Recurring and Scope columns already say whether a
    // holiday repeats yearly and which department it applies to.
    { key: 'name', label: t('holidays.name') },
    {
      key: 'date',
      label: t('status.date'),
      render: (value, row) => (
        <span className="inline-flex max-w-full items-center gap-1.5 whitespace-nowrap">
          <span>{formatDate(value)}{row.end_date && row.end_date !== value ? ` → ${formatDate(row.end_date)}` : ''}</span>
          {row.is_projected && row.source_date ? (
            <span className="text-[11px] text-slate-400" title={t('holidays.enteredFor', { date: row.source_date })}>
              {t('holidays.since', { year: String(row.source_date).slice(0, 4) })}
            </span>
          ) : null}
        </span>
      ),
    },
    {
      key: 'weekday',
      label: t('holidays.day'),
      sortable: false,
      render: (value, row) => {
        if (!value) return '—';
        const days = Number(row.days) || 1;
        return days > 1 ? `${value.slice(0, 3)} · ${t('holidays.daysUnit', { count: days })}` : value;
      },
    },
    { key: 'description', label: t('holidays.description'), sortable: false, render: (v) => v || '—' },
    {
      key: 'is_recurring',
      label: t('holidays.isRecurring'),
      render: (v, row) => (v ? (row.recurs_until ? t('holidays.recurringUntil', { year: String(row.recurs_until).slice(0, 4) }) : t('status.yes')) : t('status.no')),
    },
    {
      key: 'scope',
      label: t('holidays.scope'),
      render: (v, row) => (v === 'department' ? t('holidays.departmentPrefix', { name: row.department?.name || '—' }) : t('holidays.companyWide')),
    },
  ];

  const actions = [
    { label: tc('actions.edit'), onClick: (row) => openEdit(row) },
    { label: tc('actions.delete'), variant: 'danger', onClick: (row) => { setDeleteTarget(row); setShowDeleteModal(true); } },
  ];

  // A recurring holiday is one record shown once per selected year, so its id
  // can appear twice in the selection; bulk actions work on distinct records.
  const uniqueSelectedRows = useMemo(() => [...new Set(selectedRows)], [selectedRows]);

  const bulk = useBulkRecordActions({
    selectedRows: uniqueSelectedRows,
    setSelectedRows,
    refetch: () => refresh(),
    remove: (id) => hrService.deleteHoliday(id),
    entityLabel: 'holidays',
    confirm,
    toast,
  });

  const bulkActions = [
    { label: tc('actions.delete'), variant: 'danger', onClick: bulk.handleBulkDelete },
  ];

  // Year options = every year that already has holidays (from the API, which
  // includes the years a recurring holiday repeats into) + a small forward
  // window (so you can pre-create next year's) + the selected years, newest
  // first. This guarantees any year you imported is reachable.
  const yearOptions = useMemo(() => {
    const base = now.getFullYear();
    const set = new Set((availableYears || []).map(Number));
    for (let y = base - 1; y <= base + 2; y += 1) set.add(y);
    selectedYears.forEach((y) => set.add(y));
    return [...set]
      .filter((y) => Number.isFinite(y) && y > 0)
      .sort((a, b) => b - a)
      .map((y) => ({ value: String(y), label: String(y) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableYears, selectedYears]);

  const filters = [
    { key: 'year', label: t('holidays.year'), options: yearOptions },
    { key: 'period', label: t('holidays.show'), options: periodFilterOptions(t) },
    { key: 'scope', label: t('holidays.scope'), options: scopeFilterOptions(t) },
    { key: 'department_id', label: t('status.department'), options: [{ value: '', label: t('reviews.allDepartments') }, ...departments.map((d) => ({ value: String(d.id), label: d.name }))] },
    { key: 'recurring', label: t('holidays.isRecurring'), options: recurringFilterOptions(t) },
  ];

  const menuActions = [
    { label: t('holidays.importTitle'), onClick: openCountryImport, requires: 'create' },
    { label: t('holidays.importCsvSheet'), onClick: openImport, requires: 'create' },
    { label: t('holidays.markDefault'), onClick: openMarkModal },
  ];

  // Range placement: a multi-day holiday spans its days on the calendar.
  const calendarConfig = {
    dateKey: 'date',
    startKey: 'date',
    endKey: 'end_date',
    titleKey: (h) => h.name,
  };

  // Counts come from the API's whole-selection summary, never the current page.
  const metrics = [
    {
      label: t('holidays.totalHolidays'),
      value: summary?.total ?? pagination.total ?? 0,
      hint: summary ? t('holidays.daysOff', { count: summary.total_days ?? 0 }) : undefined,
    },
    { label: t('holidays.upcoming'), value: summary?.upcoming ?? 0 },
    { label: t('holidays.isRecurring'), value: summary?.recurring ?? 0 },
    { label: t('holidays.thisMonth'), value: summary?.this_month ?? 0 },
    { label: t('holidays.multiDay'), value: summary?.multi_day ?? 0 },
  ];

  const availableFields = [
    { key: 'name', label: t('holidays.name') },
    { key: 'date', label: t('status.date') },
    { key: 'end_date', label: t('holidays.endDate') },
    { key: 'description', label: t('holidays.description') },
    { key: 'scope', label: t('holidays.scope') },
  ];

  // --- Unified Add/Import modal derived state ----------------------------------
  const isImportTab = !editing && createTab === 'import';
  const selectedImportCount = previewRows.filter((r) => r.include && r.name.trim()).length;
  // Header tri-state checkboxes operate over the "includable" rows (not already added).
  const includableRows = previewRows.filter((r) => !r.exists);
  const allIncluded = includableRows.length > 0 && includableRows.every((r) => r.include);
  const someIncluded = previewRows.some((r) => r.include) && !allIncluded;
  const allRecurring = previewRows.length > 0 && previewRows.every((r) => r.is_recurring);
  const someRecurring = previewRows.some((r) => r.is_recurring) && !allRecurring;
  const formDays = form.date && form.end_date && form.end_date >= form.date
    ? Math.round((new Date(form.end_date) - new Date(form.date)) / 86400000) + 1
    : 1;
  // Plain-words summary of the recurrence the form will save.
  const lastRepeat = resolveRecursUntil(form);
  const recurrenceSummary = !form.is_recurring
    ? t('holidays.doesNotRepeatLabel')
    : lastRepeat
      ? t('holidays.repeatsUntilSummary', { date: formatDate(lastRepeat), count: Math.max(1, Number(lastRepeat.slice(0, 4)) - Number((form.date || lastRepeat).slice(0, 4)) + 1) })
      : t('holidays.repeatsYearly');

  const renderHolidayFooter = () => {
    if (editing || createTab === 'manual') {
      return (
        <>
          <Button variant="secondary" onClick={() => setShowModal(false)}>{tc('actions.cancel')}</Button>
          <Button onClick={handleSave} disabled={saving}>{saving ? tc('actions.loading') : (editing ? t('shared.saveChanges') : t('holidays.add'))}</Button>
        </>
      );
    }
    if (importStep === 'result') {
      return <Button variant="secondary" onClick={() => setShowModal(false)}>{tc('actions.close')}</Button>;
    }
    if (importStep === 'review') {
      return (
        <>
          <Button variant="secondary" onClick={() => { setImportStep('form'); setCountryError(''); }} disabled={countryImporting}>{tc('actions.back')}</Button>
          <Button onClick={handleCountryImport} disabled={countryImporting || selectedImportCount === 0}>
            {countryImporting ? t('holidays.importing') : t('holidays.importSelected', { count: selectedImportCount })}
          </Button>
        </>
      );
    }
    return (
      <>
        <Button variant="secondary" onClick={() => setShowModal(false)} disabled={countryImporting}>{tc('actions.cancel')}</Button>
        <Button onClick={handlePreview} disabled={countryImporting || countriesLoading}>
          {countryImporting ? t('holidays.loading') : t('holidays.previewHolidays')}
        </Button>
      </>
    );
  };

  const deleteMessage = deleteTarget?.is_recurring
    ? t('holidays.deleteRecurringMessage', { name: deleteTarget?.name, year: String(deleteTarget?.date || '').slice(0, 4) })
    : t('holidays.deleteMessage', { name: deleteTarget?.name || t('holidays.thisHoliday') });

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <RecordsView
        moduleLabel={t('holidays.title')}
        storageKey="hr-holidays"
        primaryAction={{ label: t('holidays.add'), onClick: openCreate }}
        menuActions={menuActions}
        columns={columns}
        data={holidays}
        metrics={metrics}
        loading={loading}
        error={error}
        onRetry={() => fetchHolidays(pagination.current_page, pagination.per_page)}
        emptyMessage={t('holidays.empty')}
        pagination={pagination}
        onPageChange={(page) => fetchHolidays(page, pagination.per_page)}
        onPerPageChange={(perPage) => {
          setPagination((current) => ({ ...current, per_page: perPage, current_page: 1 }));
        }}
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('holidays.searchPlaceholder')}
        filters={filters}
        filterValues={filterValues}
        onFilterChange={setFilterValues}
        availableFields={availableFields}
        sortBy={sortBy}
        sortOrder={sortOrder}
        onSort={(key, order) => { setSortBy(key); setSortOrder(order); }}
        actions={actions}
        selectable
        selectedRows={selectedRows}
        onSelectionChange={setSelectedRows}
        bulkActions={bulkActions}
        onRowClick={(row) => openEdit(row)}
        rowKey={(row) => row.occurrence_key || row.id}
        calendarConfig={calendarConfig}
        allowedViewTypes={['table', 'calendar']}
        defaultViewType="table"
        onViewModeChange={setViewMode}
      />

      {/* Add / Import Holiday — unified modal (manual form + public-holiday import) */}
      <Modal
        isOpen={showModal}
        onClose={() => { if (saving || countryImporting) return; setShowModal(false); }}
        placement="right"
        size={isImportTab && importStep === 'review' ? 'xl' : 'lg'}
        title={editing ? t('holidays.edit') : t('holidays.add')}
        footer={renderHolidayFooter()}
      >
        {/* Mode tabs — only when creating (editing is always the manual form) */}
        {!editing && (
          <div role="tablist" aria-label={t('holidays.addMode')} className="mb-5 inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
            {[{ id: 'manual', label: t('holidays.add') }, { id: 'import', label: t('holidays.importPublic') }].map((tab) => {
              const active = createTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  onClick={() => switchCreateTab(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${active ? 'bg-white text-primary-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        )}

        {(editing || createTab === 'manual') ? (
          <div className="space-y-4" role="tabpanel">
            {editing?.is_recurring ? (
              <div className="rounded-lg border border-violet-100 bg-violet-50 p-3 text-xs text-violet-800">
                {t('holidays.editingRecurringNote', { until: editing.recurs_until ? t('holidays.editingRecurringUntil', { date: formatDate(editing.recurs_until) }) : '', date: formatDate(editing.source_date || editing.date) })}
              </div>
            ) : null}
            <Input label={`${t('holidays.name')}*`} id="hol-name" value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })} error={formErrors.name}
              placeholder={t('holidays.namePlaceholder')} />
            <div className="grid grid-cols-2 gap-4">
              <Input label={`${t('status.date')}*`} id="hol-date" type="date" value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })} error={formErrors.date} />
              {sys.isVisible('end_date') && (
                <Input label={t('holidays.endDate')} id="hol-end" type="date" value={form.end_date} min={form.date || undefined}
                  onChange={(e) => setForm({ ...form, end_date: e.target.value })}
                  required={sys.isRequired('end_date')} error={formErrors.end_date} />
              )}
            </div>
            {form.date ? (
              <p className="-mt-2 text-xs text-slate-500">
                {formDays > 1 ? t('holidays.daysOffForm', { count: formDays }) : t('holidays.singleDay')}
                {form.is_recurring ? t('holidays.recurrenceSuffix', { summary: recurrenceSummary }) : ''}
              </p>
            ) : null}
            {sys.isVisible('description') && (
              <Textarea label={t('holidays.description')} id="hol-desc" rows={2} value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                required={sys.isRequired('description')} error={formErrors.description} />
            )}
            <div className="grid grid-cols-2 gap-4">
              {sys.isVisible('is_recurring') && (
                <Select label={t('holidays.repeat')} id="hol-repeat" value={form.is_recurring ? 'yearly' : 'none'}
                  onChange={(e) => setForm({ ...form, is_recurring: e.target.value === 'yearly' })}
                  options={repeatOptions(t)} searchable={false} />
              )}
              {sys.isVisible('scope') && (
                <Select label={t('holidays.scope')} id="hol-scope" value={form.scope}
                  onChange={(e) => setForm({ ...form, scope: e.target.value })}
                  required={sys.isRequired('scope')}
                  options={[{ value: 'company', label: t('holidays.companyWide') }, { value: 'department', label: t('holidays.departmentOnly') }]}
                  searchable={false} />
              )}
            </div>
            {sys.isVisible('is_recurring') && form.is_recurring && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <div className="grid grid-cols-2 gap-4">
                  <Select label={t('holidays.ends')} id="hol-repeat-end" value={form.repeat_end}
                    onChange={(e) => setForm({ ...form, repeat_end: e.target.value })}
                    options={repeatEndOptions(t)} searchable={false} />
                  {form.repeat_end === 'on' && (
                    <Input label={t('holidays.lastOccurrence')} id="hol-repeat-until" type="date" value={form.recurs_until} min={form.date || undefined}
                      onChange={(e) => setForm({ ...form, recurs_until: e.target.value })} error={formErrors.recurs_until} />
                  )}
                  {form.repeat_end === 'after' && (
                    <Input label={t('holidays.occurrences')} id="hol-repeat-count" type="number" min={1} max={100} value={form.repeat_count}
                      onChange={(e) => setForm({ ...form, repeat_count: e.target.value })} />
                  )}
                </div>
                <p className="mt-2 text-xs text-slate-500">{recurrenceSummary}</p>
              </div>
            )}
            {sys.isVisible('department_id') && form.scope === 'department' && (
              <Select label={t('status.department')} id="hol-dept" value={form.department_id}
                onChange={(e) => setForm({ ...form, department_id: e.target.value })}
                required={sys.isRequired('department_id')}
                error={formErrors.department_id}
                options={buildNamedOptions(departments, '--')} />
            )}
            <div className="mt-6">
              <DynamicFormFields entityType="holiday" values={form} onChange={setForm} errors={formErrors || {}} customOnly />
            </div>
          </div>
        ) : importStep === 'result' ? (
          <div className="space-y-3 text-sm text-slate-700" role="tabpanel">
            <p>
              {t('holidays.importedSkipped', { imported: countryResult?.imported || 0, skipped: countryResult?.skipped || 0 })}
            </p>
            <p className="text-xs text-slate-500">
              {t('holidays.rerunSafe', { country: countryResult?.country, year: countryResult?.year })}
            </p>
          </div>
        ) : importStep === 'review' ? (
          <div className="space-y-3 text-sm" role="tabpanel">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-500">
                {t('holidays.selectedOf', { selected: selectedImportCount, total: previewRows.length, country: countryOptions.find((c) => c.value === importCountry)?.label || importCountry, year: importCountryYear })}
              </p>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                <span className="font-medium text-slate-400">{t('holidays.selectAll')}</span>
                <button type="button" onClick={() => setAllIncluded(true)} className="font-medium text-primary-600 hover:text-primary-800">{t('status.all')}</button>
                <button type="button" onClick={() => setAllIncluded(false)} className="font-medium text-slate-500 hover:text-slate-700">{tc('actions.clearAll')}</button>
                <span className="text-slate-300">|</span>
                <span className="font-medium text-slate-400">{t('holidays.isRecurring')}</span>
                <button type="button" onClick={() => setAllRecurring(true)} className="font-medium text-primary-600 hover:text-primary-800">{t('status.all')}</button>
                <button type="button" onClick={() => setAllRecurring(false)} className="font-medium text-slate-500 hover:text-slate-700">{tc('actions.clearAll')}</button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Select
                label={t('holidays.scope')}
                id="hol-scope"
                value={importScope}
                onChange={(e) => setImportScope(e.target.value)}
                options={[{ value: 'company', label: t('holidays.companyWide') }, { value: 'department', label: t('holidays.departmentOnly') }]}
                searchable={false}
              />
              {importScope === 'department' ? (
                <Select
                  label={t('status.department')}
                  id="hol-dept"
                  value={importDeptId}
                  onChange={(e) => setImportDeptId(e.target.value)}
                  options={[{ value: '', label: t('holidays.selectDepartment') }, ...departments.map((d) => ({ value: String(d.id), label: d.name }))]}
                />
              ) : <div />}
            </div>

            <div className="max-h-[48vh] overflow-auto rounded-lg border border-slate-200">
              <table className="min-w-full border-collapse">
                <thead className="bg-slate-50">
                  <tr className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="w-8 px-2 py-2">
                      <Checkbox checked={allIncluded} indeterminate={someIncluded} onChange={() => setAllIncluded(!allIncluded)} aria-label={t('holidays.selectAllHolidays')} />
                    </th>
                    <th className="px-2 py-2 text-start">{t('status.holiday')}</th>
                    <th className="px-2 py-2 text-start">{t('status.date')}</th>
                    <th className="px-2 py-2 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <Checkbox checked={allRecurring} indeterminate={someRecurring} onChange={() => setAllRecurring(!allRecurring)} aria-label={t('holidays.setAllRecurring')} />
                        <span>{t('holidays.isRecurring')}</span>
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((r, idx) => (
                    <tr key={idx} className={r.include ? '' : 'opacity-50'}>
                      <td className="border-t border-slate-100 px-2 py-1.5 align-middle">
                        <Checkbox checked={r.include} onChange={() => updatePreviewRow(idx, { include: !r.include })} aria-label={t('holidays.includeHoliday')} />
                      </td>
                      <td className="border-t border-slate-100 px-2 py-1.5">
                        <input
                          type="text"
                          value={r.name}
                          onChange={(e) => updatePreviewRow(idx, { name: e.target.value })}
                          className="w-full rounded border border-transparent bg-transparent px-1.5 py-1 text-sm text-slate-800 hover:border-slate-200 focus:border-primary-400 focus:outline-none focus:ring-1 focus:ring-primary-200"
                        />
                        {r.exists ? <span className="ms-1 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">{t('holidays.alreadyAdded')}</span> : null}
                      </td>
                      <td className="whitespace-nowrap border-t border-slate-100 px-2 py-1.5 text-slate-500">{r.date}</td>
                      <td className="border-t border-slate-100 px-2 py-1.5">
                        <div className="flex justify-center">
                          <Checkbox checked={!!r.is_recurring} onChange={() => updatePreviewRow(idx, { is_recurring: !r.is_recurring })} aria-label={t('holidays.isRecurring')} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {countryError ? <p className="text-xs text-red-600">{countryError}</p> : null}
          </div>
        ) : (
          <div className="space-y-5 text-sm" role="tabpanel">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              {t('holidays.pickCountryDescription')}
            </div>

            <Select
              label={t('holidays.country')}
              id="hol-country"
              value={importCountry}
              onChange={(e) => setImportCountry(e.target.value)}
              options={[{ value: '', label: countriesLoading ? t('holidays.loadingCountries') : t('holidays.selectCountry') }, ...countryOptions]}
              disabled={countriesLoading}
              searchable
            />

            <Input
              label={t('holidays.year')}
              id="hol-year"
              type="number"
              min={2000}
              max={2100}
              value={importCountryYear}
              onChange={(e) => setImportCountryYear(e.target.value)}
            />

            {countryError ? <p className="text-xs text-red-600">{countryError}</p> : null}
          </div>
        )}
      </Modal>

      {/* Delete confirmation */}
      <ConfirmDialog
        isOpen={showDeleteModal}
        variant="danger"
        title={t('holidays.deleteTitle')}
        message={deleteMessage}
        confirmLabel={t('shared.yesDelete')}
        cancelLabel={tc('actions.cancel')}
        onConfirm={handleDelete}
        onCancel={() => { setShowDeleteModal(false); setDeleteTarget(null); }}
      />

      {/* Mark Default Holidays Modal */}
      <Modal
        isOpen={showMarkModal}
        onClose={() => (markingDefaults ? null : setShowMarkModal(false))}
        title={t('holidays.markHoliday')}
        placement="right"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowMarkModal(false)} disabled={markingDefaults}>
              {tc('actions.cancel')}
            </Button>
            <Button variant="primary" onClick={handleSaveMarkDefaults} disabled={markingDefaults}>
              <svg className="mr-1.5 h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
              {markingDefaults ? t('holidays.saving') : tc('actions.save')}
            </Button>
          </>
        }
      >
        <p className="mb-4 text-sm text-slate-600">
          {t('holidays.markWeekdayDescription')}
        </p>
        <div className="mb-4">
          <Select
            label={t('holidays.year')}
            id="mark-year"
            value={markYear}
            onChange={(e) => setMarkYear(e.target.value)}
            options={yearOptions}
            searchable={false}
            className="w-40"
          />
        </div>
        <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2">
          {MARK_DAY_OPTIONS.map((d) => (
            <label key={d.key} className="inline-flex items-center gap-2 text-sm text-slate-700">
              <Checkbox
                checked={markDays[d.key]}
                onChange={() => toggleMarkDay(d.key)}
              />
              {t(d.labelKey)}
            </label>
          ))}
        </div>
        <label className="mb-1 block text-sm font-medium text-slate-900" htmlFor="mark-occasion">{t('holidays.occasion')}</label>
        <Input
          id="mark-occasion"
          placeholder={t('holidays.occasion')}
          value={markOccasion}
          onChange={(e) => setMarkOccasion(e.target.value)}
        />
        {markError ? (
          <p className="mt-2 text-xs text-red-600">{markError}</p>
        ) : null}
      </Modal>

      {/* Bulk Import Modal — CSV file / Google Sheet link / pasted rows */}
      <Modal
        isOpen={showImport}
        onClose={() => (importing ? null : setShowImport(false))}
        title={t('holidays.importHolidays')}
        placement="right"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowImport(false)} disabled={importing}>
              {importResult ? tc('actions.close') : tc('actions.cancel')}
            </Button>
            {!importResult && (
              <Button onClick={handleImport} disabled={importing}>
                {importing ? t('holidays.importing') : t('attendance.import')}
              </Button>
            )}
          </>
        }
      >
        {importResult ? (
          <div className="space-y-3 text-sm text-slate-700">
            <p>
              {t('holidays.importedSkipped', { imported: importResult.imported || 0, skipped: importResult.skipped || 0 })}
            </p>
            {importResult.errors?.length ? (
              <div className="max-h-56 overflow-auto rounded border border-slate-200 bg-slate-50 p-2 text-xs">
                {importResult.errors.map((e, i) => (
                  <div key={i} className="text-slate-600">{e}</div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-500">{t('holidays.noRowErrors')}</p>
            )}
          </div>
        ) : (
          <div className="space-y-5 text-sm">
            {/* Format help + sample download */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
              <p className="font-medium text-slate-700">{t('holidays.columnsHeader')}</p>
              <code className="mt-1 block break-words text-[11px] text-slate-500">
                name, date, end_date, description, is_recurring, repeat_until, scope, department
              </code>
              <p className="mt-1">
                {t('holidays.formatRequiredNote')}
              </p>
              <button
                type="button"
                onClick={downloadSampleCsv}
                className="mt-2 font-medium text-primary-600 hover:text-primary-800"
              >
                {t('holidays.downloadSample')}
              </button>
            </div>

            {/* 1. CSV upload */}
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-900">{t('holidays.uploadCsv')}</label>
              <input
                type="file"
                accept=".csv,text/csv"
                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                className="block w-full text-sm text-slate-600 file:me-3 file:rounded-lg file:border-0 file:bg-primary-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-primary-700 hover:file:bg-primary-100"
              />
              {importFile ? <p className="mt-1 text-xs text-slate-500">{t('holidays.selectedFile', { name: importFile.name })}</p> : null}
            </div>

            <div className="text-center text-xs font-medium uppercase tracking-wide text-slate-400">{t('holidays.or')}</div>

            {/* 2. Google Sheet link */}
            <Input
              label={t('holidays.sheetLink')}
              placeholder="https://docs.google.com/spreadsheets/d/.../edit"
              value={importSheetUrl}
              onChange={(e) => setImportSheetUrl(e.target.value)}
            />
            <p className="-mt-3 text-xs text-slate-400">
              {t('holidays.sheetShareNote')}
            </p>

            <div className="text-center text-xs font-medium uppercase tracking-wide text-slate-400">{t('holidays.or')}</div>

            {/* 3. Paste rows */}
            <div>
              <Textarea
                label={t('holidays.pasteRows')}
                rows={4}
                value={importContent}
                onChange={(e) => setImportContent(e.target.value)}
                placeholder={"name\tdate\tend_date\nNew Year's Day\t2026-01-01\t"}
              />
              <p className="mt-1 text-xs text-slate-400">
                {t('holidays.pasteNote')}
              </p>
            </div>

            {importError ? <p className="text-xs text-red-600">{importError}</p> : null}
          </div>
        )}
      </Modal>

      {/* Mark Default Holidays — Confirmation */}
      <ConfirmDialog
        isOpen={showMarkConfirm}
        variant="danger"
        title={t('holidays.markConfirm')}
        message={t('holidays.markConfirmMessage', { year: markYear })}
        confirmLabel={markingDefaults ? t('holidays.saving') : t('holidays.yesSaveIt')}
        cancelLabel={tc('actions.cancel')}
        onConfirm={handleConfirmMarkDefaults}
        onCancel={() => (markingDefaults ? null : setShowMarkConfirm(false))}
      />

      {/* Bulk-delete confirmation (shared imperative ConfirmDialog) */}
      <ConfirmDialogEl />
    </div>
  );
}
