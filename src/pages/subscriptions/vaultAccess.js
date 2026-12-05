import i18n from '../../i18n';

/**
 * Human labels for `access_via` on vault items/folders — why the current user
 * can see a credential. Mirrors DocumentAccessService::vaultAccessReason.
 * Labels are resolved through i18n at call time (billing namespace).
 */
export function vaultAccessLabel(reason) {
  return i18n.t(`billing:vault.access.${reason}`, {
    defaultValue: i18n.t('billing:vault.access.fallback'),
  });
}

export function vaultFolderAccessLabel(reason) {
  return i18n.t(`billing:vault.folderAccess.${reason}`, {
    defaultValue: i18n.t('billing:vault.folderAccess.direct'),
  });
}

/** Options for a "Move to folder" picker: Unfiled + every folder the user can manage. */
export function folderOptions(folders, current = null) {
  const out = [{ value: '', label: i18n.t('billing:vault.noFolderOption') }];
  const seen = new Set();
  (folders || []).forEach((f) => {
    if (!f?.can_manage) return;
    seen.add(String(f.id));
    out.push({ value: String(f.id), label: f.name });
  });
  // Keep the item's current folder selectable even if the user can't manage it.
  if (current?.id && !seen.has(String(current.id))) {
    out.push({ value: String(current.id), label: current.name });
  }
  return out;
}
