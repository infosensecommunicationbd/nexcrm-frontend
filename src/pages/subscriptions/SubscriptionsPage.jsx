import useAuth from '../../hooks/useAuth';
import { usePageTitle } from '../../contexts/PageTitleContext';
import { useTranslation } from 'react-i18next';
import VaultItemList from './VaultItemList';

/**
 * "App Vault": every credential the user can see — logins (saved from the
 * browser extension) and subscription apps. Org-admins create/share. Credentials
 * are private until shared: only the org OWNER (and super-admin) sees every
 * item — everyone else, other admins included, sees what they created or were
 * shared, and can reveal/copy. The Download Extension button + install modal
 * live in the toolbar (VaultItemList → InstallExtensionButton).
 */
export default function SubscriptionsPage() {
  const { t } = useTranslation('billing');
  usePageTitle(t('vault.title'));
  const { user } = useAuth();
  const roleSlug = user?.role?.slug || user?.role || '';
  const isAdmin = ['organization', 'super-admin'].includes(roleSlug);
  // Mirrors DocumentAccessService::isVaultAdmin — who sees the whole vault.
  const seesAll = roleSlug === 'super-admin' || (roleSlug === 'organization' && user?.is_org_owner === true);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <VaultItemList type="all" isAdmin={isAdmin} seesAll={seesAll} />
    </div>
  );
}
