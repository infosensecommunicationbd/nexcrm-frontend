import { ROUTES } from '../../../constants/routes';

/**
 * Help Center — footer item, visible to every role (including clients).
 * Article visibility is filtered server-side by audience, so the link itself
 * is safe to show to everyone. Sits just above Settings (order 99).
 */
export default {
  id: 'help-center',
  label: 'Help Center', labelKey: 'modules.helpCenter',
  icon: 'HelpCircle',
  path: ROUTES.HELP_CENTER,
  roles: 'all',
  type: 'footer',
  order: 98,
};
