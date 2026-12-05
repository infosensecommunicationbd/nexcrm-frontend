import { ROLE_GROUPS } from '../roleGroups';
import { ROUTES } from '../../../constants/routes';

// Top-level link sitting directly beneath Dashboard. The former "Events" group
// was dissolved: My Calendar lives here, while Events & Announcements moved into
// the HR Portal (see modules/hr.js). Meetings live in the Sales hub.
export default {
  id: 'my-calendar',
  label: 'Calendar', labelKey: 'modules.myCalendar',
  icon: 'CalendarDays',
  path: ROUTES.MY_CALENDAR,
  roles: ROLE_GROUPS.ALL_INTERNAL,
  type: 'direct',
  order: 0.5,
};
