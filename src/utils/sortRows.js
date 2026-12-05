/**
 * Generic client-side row sort for RecordsView list pages that sort in the
 * browser (rather than re-fetching from the API). Numbers compare numerically;
 * everything else compares as a case-insensitive, numeric-aware locale string.
 * null/undefined always sort last. Returns a new array (never mutates `rows`).
 *
 * Pair with RecordsView's `sortBy`/`sortOrder`/`onSort` props:
 *   const data = useMemo(() => sortRows(filtered, sortBy, sortOrder), [filtered, sortBy, sortOrder]);
 */
export function sortRows(rows, sortBy, sortOrder = 'asc') {
  if (!sortBy || !Array.isArray(rows)) return rows;
  const dir = sortOrder === 'desc' ? -1 : 1;
  return [...rows].sort((a, b) => {
    const av = a?.[sortBy];
    const bv = b?.[sortBy];
    if (av == null && bv == null) return 0;
    if (av == null) return 1;
    if (bv == null) return -1;
    if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
    return String(av).localeCompare(String(bv), undefined, { numeric: true }) * dir;
  });
}

export default sortRows;
