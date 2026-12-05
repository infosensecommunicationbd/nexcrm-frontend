import AnnouncementList from '../announcements/AnnouncementList';
import systemAnnouncementService from '../../services/systemAnnouncementService';
import { useTranslation } from 'react-i18next';

/**
 * Platform-wide announcements managed by the super-admin. Reuses the org-level
 * AnnouncementList UI (card gallery, image upload, detail view) but points at
 * the /super-admin/announcements endpoints. These broadcast to matching users
 * across ALL organizations via the login pop-up.
 */
export default function SystemAnnouncements() {
  const { t } = useTranslation('admin');
  return (
    <AnnouncementList
      service={systemAnnouncementService}
      pageTitle={t('announcements.pageTitle')}
      scopeNote={t('announcements.scopeNote')}
      heading={t('announcements.heading')}
      headingNote={t('announcements.headingNote')}
      useDetailRoute={false}
      showCustomFields={false}
      allowImport={false}
    />
  );
}
