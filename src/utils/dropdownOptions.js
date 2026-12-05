/**
 * Build a deduplicated, alphabetically-sorted dropdown options array
 * from a list of name/id records (departments, designations, etc.).
 *
 * Dedupes by id first (collapses true duplicates), then by trimmed
 * lowercase name (collapses records that share a display name even if
 * their ids differ — e.g. two "Engineering" rows). Always emits the
 * provided "all" option at index 0.
 */
export function buildNamedOptions(items, allLabel = 'All') {
  const opts = [{ value: '', label: allLabel }];
  if (!Array.isArray(items)) return opts;

  const seenIds = new Set();
  const seenNames = new Set();
  const unique = [];

  for (const item of items) {
    if (!item) continue;
    const id = item.id;
    const name = (item.name ?? '').toString().trim();
    if (!name) continue;
    const nameKey = name.toLowerCase();
    if (id != null && seenIds.has(id)) continue;
    if (seenNames.has(nameKey)) continue;
    if (id != null) seenIds.add(id);
    seenNames.add(nameKey);
    unique.push({ id, name });
  }

  unique.sort((a, b) => a.name.localeCompare(b.name));

  for (const u of unique) {
    opts.push({ value: u.id, label: u.name });
  }
  return opts;
}
