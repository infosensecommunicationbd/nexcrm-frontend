import { ROLE_GROUPS } from '../roleGroups';
import { ROUTES } from '../../../constants/routes';

export default {
  id: 'hr',
  label: 'HR', labelKey: 'modules.hr',
  icon: 'Users',
  // Group is visible to all internal staff so the personal items below (Events,
  // Announcements) reach non-admins; the admin-only children keep their own
  // ORG_ADMIN roles and stay hidden from sales/support/employee.
  roles: ROLE_GROUPS.ALL_INTERNAL,
  type: 'group',
  order: 4, // after Finance (3), before Sales (5)
  children: [
    { id: 'hr-employees', label: 'Employees', labelKey: 'hr.employees', icon: 'UserPlus', path: ROUTES.HR_EMPLOYEES, roles: ROLE_GROUPS.ORG_ADMIN },
    { id: 'hr-leaves', label: 'Leaves', labelKey: 'hr.leaves', icon: 'CalendarOff', path: ROUTES.HR_LEAVES, roles: ROLE_GROUPS.ORG_ADMIN },
    // Leave Types, Departments & Designations now live in Settings (left nav),
    // not here — see src/pages/settings/Settings.jsx.
    { id: 'hr-attendance', label: 'Attendance', labelKey: 'hr.attendance', icon: 'ClipboardCheck', path: ROUTES.HR_ATTENDANCE, roles: ROLE_GROUPS.ORG_ADMIN },
    // Personal time tracking still lives as the "My Time" tab inside the Attendance
    // page (route ROUTES.HR_MY_TIME) — it just no longer gets its own sidebar item.
    { id: 'hr-shift-roster', label: 'Shift Roster', labelKey: 'hr.shiftRoster', icon: 'Clock', path: ROUTES.HR_SHIFT_ROSTER, roles: ROLE_GROUPS.ORG_ADMIN },
    { id: 'hr-holidays', label: 'Holidays', labelKey: 'hr.holidays', icon: 'Star', path: ROUTES.HR_HOLIDAYS, roles: ROLE_GROUPS.ORG_ADMIN },
    { id: 'hr-goals', label: 'Goals', labelKey: 'hr.goals', icon: 'Target', path: ROUTES.HR_GOALS, roles: ROLE_GROUPS.ORG_ADMIN },
    // Personal goals hub — every internal role with a linked employee profile.
    { id: 'hr-my-goals', label: 'My Goals', labelKey: 'hr.myGoals', icon: 'Target', path: ROUTES.HR_MY_GOALS, roles: ROLE_GROUPS.ALL_INTERNAL },
    // Personal paperwork hub — own ID card (front + back), appointment letter signing/download,
    // and HR-filed documents. Every internal role with a linked employee profile.
    { id: 'hr-my-documents', label: 'My Documents', labelKey: 'hr.myDocuments', icon: 'FileText', path: ROUTES.HR_MY_DOCUMENTS, roles: ROLE_GROUPS.ALL_INTERNAL },
    // Personal leave — balance, own requests, and Apply Leave (incl. hand-picked
    // Specific Days). Applications go to HR → Leaves for approval.
    { id: 'hr-my-leaves', label: 'My Leave', labelKey: 'hr.myLeave', icon: 'CalendarDays', path: ROUTES.HR_MY_LEAVES, roles: ROLE_GROUPS.ALL_INTERNAL },
    { id: 'hr-reviews', label: 'Reviews', labelKey: 'hr.reviews', icon: 'FileCheck', path: ROUTES.HR_REVIEWS, roles: ROLE_GROUPS.ORG_ADMIN },
    { id: 'hr-incentives', label: 'Incentives', labelKey: 'hr.incentives', icon: 'Gift', path: ROUTES.HR_INCENTIVES, roles: ROLE_GROUPS.ORG_ADMIN },
    // Moved here from the former "Events" group.
    { id: 'events', label: 'Events', labelKey: 'hr.events', icon: 'Sparkles', path: ROUTES.EVENTS, roles: ROLE_GROUPS.ALL_INTERNAL },
    { id: 'announcements', label: 'Announcements', labelKey: 'hr.announcements', icon: 'Bell', path: ROUTES.ANNOUNCEMENTS, roles: ROLE_GROUPS.ALL_INTERNAL },
  ],
};
