// Shared client-side CSV export for surfaces that don't go through RecordsView's
// built-in export (e.g. the Tasks workspace and the Projects/Tasks tree). Mirrors
// RecordsView's column-based serialization.

function cell(value) {
  if (value === null || value === undefined) return '';
  if (Array.isArray(value)) return value.map(cell).join('; ');
  if (typeof value === 'object') {
    return value.name || value.title || value.label || value.email || '';
  }
  return String(value);
}

/**
 * Build a CSV from row objects + column defs (`[{ key, label }]`) and trigger a download.
 * Skips the `actions`/`select` columns. Values are read by `row[column.key]`, or by
 * `column.exportValue(row)` when a column defines one (definition-driven columns
 * resolve relations / custom_fields that way).
 */
// i18n phase 2 note: no UI-originated strings live here — column headers come
// from the callers' (already localized) column definitions. The default
// download name 'export' is a filename slug and intentionally stays as-is in
// every locale.
export function exportRowsToCsv(rows, columns, name = 'export') {
  const cols = (columns || []).filter((c) => c.key && c.key !== 'actions' && c.key !== 'select');
  const headers = cols.map((c) => c.label ?? c.key);
  const valueOf = (row, c) => (typeof c.exportValue === 'function' ? c.exportValue(row) : row[c.key]);
  const body = (rows || []).map((row) => cols.map((c) => cell(valueOf(row, c)).replace(/"/g, '""')));
  const csv = [headers.join(','), ...body.map((r) => r.map((v) => `"${v}"`).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name}.csv`;
  // A detached anchor's click() does not trigger a download in Firefox.
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Page through a paginated list endpoint and return every matching row.
 *
 * `fetcher(params)` must resolve to the standard `{ data: { items, pagination } }`
 * envelope. Used by the Finance lists so "Export" covers the full filtered ledger
 * instead of just the 25 rows currently on screen. Bounded by `maxPages` so a bad
 * `last_page` can never loop forever.
 */
export async function fetchAllPages(fetcher, params = {}, { perPage = 100, maxPages = 200 } = {}) {
  const all = [];
  let page = 1;
  while (page <= maxPages) {
    const res = await fetcher({ ...params, page, per_page: perPage });
    const items = res?.data?.items || [];
    all.push(...items);
    const lastPage = res?.data?.pagination?.last_page || 1;
    if (page >= lastPage || items.length === 0) break;
    page += 1;
  }
  return all;
}

export default exportRowsToCsv;
