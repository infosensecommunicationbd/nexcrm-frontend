import { ROLE_GROUPS } from '../roleGroups';
import { ROUTES } from '../../../constants/routes';

export default {
  id: 'marketing',
  label: 'Marketing', labelKey: 'modules.marketing',
  icon: 'Megaphone',
  roles: ROLE_GROUPS.CRM,
  type: 'group',
  order: 6, // after Sales (5), before Products (7)
  children: [
    { id: 'marketing-campaigns', label: 'Campaigns', labelKey: 'marketing.campaigns', icon: 'Megaphone', path: ROUTES.MARKETING_CAMPAIGNS, roles: ROLE_GROUPS.CRM },
    { id: 'marketing-email-social', label: 'Email & Social', labelKey: 'marketing.emailSocial', icon: 'Mail', path: ROUTES.MARKETING_EMAIL_SOCIAL, roles: ROLE_GROUPS.CRM },
    { id: 'marketing-ads', label: 'Ads', labelKey: 'marketing.ads', icon: 'Zap', path: ROUTES.MARKETING_ADS, roles: ROLE_GROUPS.CRM },
    // Events lives once, under HR (see modules/hr.js) — no duplicate entry here.
    { id: 'marketing-forms', label: 'Forms', labelKey: 'marketing.forms', icon: 'ClipboardCheck', path: ROUTES.MARKETING_FORMS, roles: ROLE_GROUPS.CRM },
    { id: 'marketing-brand', label: 'Brand Identity', labelKey: 'marketing.brand', icon: 'Star', path: ROUTES.MARKETING_BRAND, roles: ROLE_GROUPS.CRM },
    { id: 'marketing-analytics', label: 'Marketing Analytics', labelKey: 'marketing.analytics', icon: 'BarChart2', path: ROUTES.MARKETING_ANALYTICS, roles: ROLE_GROUPS.CRM },
    { id: 'marketing-inbox', label: 'Inbox', labelKey: 'marketing.inbox', icon: 'Mail', path: ROUTES.MARKETING_INBOX, roles: ROLE_GROUPS.CRM },
  ],
};
