import { Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import lazyWithRetry from '../utils/lazyWithRetry';
import LoadingState from '../components/ui/LoadingState';
import { ROUTES } from '../constants/routes';
import { ROLES } from '../constants/roles';
import { ROLE_GROUPS } from '../config/navigation/roleGroups';
import useAuth from '../hooks/useAuth';
import AuthLayout from '../layouts/AuthLayout';
import AppLayout from '../layouts/AppLayout';
import PublicLayout from '../layouts/PublicLayout';
import ProtectedRoute from './ProtectedRoute';
import RoleGuard from './RoleGuard';

/* Auth pages */
import SignIn from '../pages/auth/SignIn';
import SignUp from '../pages/auth/SignUp';
import VerifyEmail from '../pages/auth/VerifyEmail';
import TwoFactorChallenge from '../pages/auth/TwoFactorChallenge';
import TwoFactorSetup from '../pages/auth/TwoFactorSetup';
import ChangePasswordRequired from '../pages/auth/ChangePasswordRequired';
import OnboardingWizard from '../pages/onboarding/OnboardingWizard';
import CreateOrganization from '../pages/organizations/CreateOrganization';
import ForgotPassword from '../pages/auth/ForgotPassword';
import ResetPassword from '../pages/auth/ResetPassword';
import AcceptInvitation from '../pages/auth/AcceptInvitation';
import ClientLogin from '../pages/auth/ClientLogin';
import AdminLogin from '../pages/auth/AdminLogin';

/* Core pages */
import Dashboard from '../pages/dashboard/Dashboard';
import MyCalendar from '../pages/my-calendar/MyCalendar';
import MeetingList from '../pages/meetings/MeetingList';
import MeetingDetails from '../pages/meetings/MeetingDetails';

/* Sales hub */
import SalesDashboard from '../pages/sales/SalesDashboard';
import SalesTasks from '../pages/sales/SalesTasks';
import SchedulingPages from '../pages/sales/SchedulingPages';
import SequenceList from '../pages/sales/SequenceList';
import SequenceDetail from '../pages/sales/SequenceDetail';
import EmailTemplates from '../pages/sales/EmailTemplates';
import Documents from '../pages/sales/Documents';
import Reporting from '../pages/sales/Reporting';
import BookingPage from '../pages/public/BookingPage';
import PublicDocumentView from '../pages/public/PublicDocumentView';
import PublicFormView from '../pages/public/PublicFormView';
import LandingPage from '../pages/landing/LandingPage';

/* Marketing hub */
import Campaigns from '../pages/marketing/Campaigns';
import CampaignDetail from '../pages/marketing/CampaignDetail';
import MarketingAnalytics from '../pages/marketing/MarketingAnalytics';
import EmailSocial from '../pages/marketing/EmailSocial';
import Ads from '../pages/marketing/Ads';
import AdCampaignDetail from '../pages/marketing/AdCampaignDetail';
import Forms from '../pages/marketing/Forms';
import FormDetail from '../pages/marketing/FormDetail';
import BrandIdentity from '../pages/marketing/BrandIdentity';

/* Products hub */
import ProductsPage from '../pages/products/ProductsPage';
import ProductDetails from '../pages/products/ProductDetails';
import InventoryPage from '../pages/products/InventoryPage';
import QuotesPage from '../pages/products/QuotesPage';
import QuoteBuilder from '../pages/products/QuoteBuilder';
import QuoteDetail from '../pages/products/QuoteDetail';
import CustomerSubscriptionsPage from '../pages/products/SubscriptionsPage';
import SubscriptionDetail from '../pages/products/SubscriptionDetail';
import CouponsPage from '../pages/products/CouponsPage';
import PublicQuoteView from '../pages/public/PublicQuoteView';
import PublicInvoiceView from '../pages/public/PublicInvoiceView';
import Inbox from '../pages/marketing/Inbox';
import PublicInboxForm from '../pages/public/PublicInboxForm';
import BillingOverview from '../pages/billing/BillingOverview';
import BillingInvoices from '../pages/billing/BillingInvoices';
import BillingInvoiceEditor from '../pages/billing/BillingInvoiceEditor';
import BillingInvoiceView from '../pages/billing/BillingInvoiceView';
import VerifyCard from '../pages/public/VerifyCard';

import AnnouncementList from '../pages/announcements/AnnouncementList';
import AnnouncementDetails from '../pages/announcements/AnnouncementDetails';
import EventList from '../pages/events/EventList';
import EventDetails from '../pages/events/EventDetails';
import Settings from '../pages/settings/Settings';
// TEMPORARY UI gallery (nexcrm-ui skill) — safe to delete this import + its route below.
import UiStyleguide from '../pages/_styleguide/UiStyleguide';

/* CRM */
import CrmOverview from '../pages/crm/CrmOverview';
import ContactList from '../pages/contacts/ContactList';
import ContactDetails from '../pages/contacts/ContactDetails';
import CompanyList from '../pages/companies/CompanyList';
import CompanyDetails from '../pages/companies/CompanyDetails';
import LeadList from '../pages/leads/LeadList';
import LeadDetails from '../pages/leads/LeadDetails';
import DealList from '../pages/deals/DealList';
import DealDetails from '../pages/deals/DealDetails';
import SubDealDetails from '../pages/deals/SubDealDetails';

/* Projects & Tasks */
import ProjectList from '../pages/projects/ProjectList';
import ProjectDetails from '../pages/projects/ProjectDetails';
import ProjectContextPage from '../pages/projects/ProjectContextPage';
import TaskList from '../pages/tasks/TaskList';
import TaskDetails from '../pages/tasks/TaskDetails';

/* Support */
import TicketList from '../pages/tickets/TicketList';
import TicketDetails from '../pages/tickets/TicketDetails';
import SubscriptionsPage from '../pages/subscriptions/SubscriptionsPage';
import VaultItemDetails from '../pages/subscriptions/VaultItemDetails';
import KnowledgeBase from '../pages/support/KnowledgeBase';

/* Automation */
import AutomationList from '../pages/automations/AutomationList';
import AutomationDetails from '../pages/automations/AutomationDetails';
import AutomationTemplates from '../pages/automations/AutomationTemplates';
import AutomationRunHistory from '../pages/automations/AutomationRunHistory';
// React Flow canvas is heavy — lazy-load so it stays out of the main bundle.
// lazyWithRetry: a stale deploy would otherwise 404 this chunk and crash the route into
// the full-page "Something Went Wrong" boundary — recover with a one-time reload instead.
const WorkflowBuilder = lazyWithRetry(() => import('../pages/automations/builder/WorkflowBuilder'), 'WorkflowBuilder');
const BuilderFallback = <LoadingState message="Loading builder…" className="py-16" spinnerClassName="h-8 w-8" />;
import NotificationsPage from '../pages/notifications/NotificationsPage';

/* AI Help */
import AiHelp from '../pages/ai-help/AiHelp';

/* CRM Clients */
import ClientList from '../pages/clients/ClientList';
import ClientDetailsPage from '../pages/clients/ClientDetails';
import PlanList from '../pages/plans/PlanList';
import PlanDetails from '../pages/plans/PlanDetails';

/* Client Portal */
import ClientDashboard from '../pages/client-dashboard/ClientDashboard';
import ClientProjects from '../pages/client-dashboard/ClientProjects';
import ClientProjectDetails from '../pages/client-dashboard/ClientProjectDetails';
import ClientTickets from '../pages/client-dashboard/ClientTickets';
import ClientTicketDetails from '../pages/client-dashboard/ClientTicketDetails';
import ClientDocuments from '../pages/client-dashboard/ClientDocuments';

/* Admin / Users */
import EmployeeDetails from '../pages/employees/EmployeeDetails';

/* Finance */
import FinanceOverview from '../pages/finance/FinanceOverview';
import FinanceClientPOs from '../pages/finance/FinanceClientPOs';
import FinanceVendorCosts from '../pages/finance/FinanceVendorCosts';
import FinanceVendorPayments from '../pages/finance/FinanceVendorPayments';
import FinanceInvoices from '../pages/finance/FinanceInvoices';
import InvoiceDocument from '../pages/finance/InvoiceDocument';
import FinanceClientPayments from '../pages/finance/FinanceClientPayments';
import FinanceSummary from '../pages/finance/FinanceSummary';

/* Super Admin */
import SuperAdminLayout from '../layouts/SuperAdminLayout';
import SuperAdminDashboard from '../pages/super-admin/SuperAdminDashboard';
import OrganizationsList from '../pages/super-admin/OrganizationsList';
import OrganizationDetail from '../pages/super-admin/OrganizationDetail';
import AuditLog from '../pages/super-admin/AuditLog';
import SuperAdminUsers from '../pages/super-admin/SuperAdminUsers';
import SuperAdminSecurity from '../pages/super-admin/SuperAdminSecurity';
import SystemSettings from '../pages/super-admin/SystemSettings';
import SystemTickets from '../pages/super-admin/SystemTickets';
import FeedbackList from '../pages/super-admin/FeedbackList';
import SuperAdminPartners from '../pages/super-admin/SuperAdminPartners';
import ContactInquiries from '../pages/super-admin/ContactInquiries';
import SystemAnnouncements from '../pages/super-admin/SystemAnnouncements';

/* HR Portal */
import HrEmployeeList from '../pages/hr/employees/HrEmployeeList';
import HrEmployeeAdd from '../pages/hr/employees/HrEmployeeAdd';
import HrEmployeeDetails from '../pages/hr/employees/HrEmployeeDetails';
import LeaveList from '../pages/hr/leaves/LeaveList';
import MyLeave from '../pages/hr/leaves/MyLeave';
// Leave Types, Departments & Designations moved into Settings; their old
// /hr/* routes now redirect to the Settings deep links (see below).
import ShiftRoster from '../pages/hr/shift-roster/ShiftRoster';
import BulkShiftAssign from '../pages/hr/shift-roster/BulkShiftAssign';
import AttendanceList from '../pages/hr/attendance/AttendanceList';
import MarkAttendance from '../pages/hr/attendance/MarkAttendance';
import HolidayList from '../pages/hr/holidays/HolidayList';
import GoalsList from '../pages/hr/goals/GoalsList';
import MyGoals from '../pages/hr/goals/MyGoals';
import MyDocuments from '../pages/hr/employees/MyDocuments';
import ReviewsList from '../pages/hr/reviews/ReviewsList';
import EmployeeReviewDetails from '../pages/hr/reviews/EmployeeReviewDetails';
import IncentivesList from '../pages/hr/incentives/IncentivesList';
import EmployeeIncentiveDetails from '../pages/hr/incentives/EmployeeIncentiveDetails';
import ManageUsers from '../pages/account/ManageUsers';
// Plan & Features / Billing pages removed — consolidated into Settings →
// Subscription; the old routes now redirect there (see below).
import PrivacyPolicy from '../pages/legal/PrivacyPolicy';
import TermsOfService from '../pages/legal/TermsOfService';
import PartnersPage from '../pages/landing/PartnersPage';
import PartnerDashboard from '../pages/partners/PartnerDashboard';
import Agency from '../pages/agency/Agency';
import AgencyAccept from '../pages/agency/AgencyAccept';
import Support from '../pages/support/Support';
import ContactUs from '../pages/public/ContactUs';
import NotFound from '../pages/public/NotFound';
import SupportTickets from '../pages/support/SupportTickets';
import SupportTicketDetails from '../pages/support/SupportTicketDetails';
import HelpCenter from '../pages/help-center/HelpCenter';
import HelpArticlesList from '../pages/super-admin/HelpArticlesList';


/** The signed-in user's home route, by role. */
function roleHomeFor(user) {
  const role = user?.role?.slug || user?.role || '';
  return role === ROLES.CLIENT ? ROUTES.CLIENT_DASHBOARD
    : role === ROLES.SUPER_ADMIN ? ROUTES.SUPER_ADMIN_DASHBOARD
    : ROUTES.DASHBOARD;
}

/**
 * Catch-all for unknown routes. Authenticated users go to their role's home
 * (never to sign-in — a stray/legacy link like /meetings/:id must not look like
 * an auto sign-out); unauthenticated users get a real public 404 page instead
 * of a silent bounce to sign-in.
 */
function NotFoundRedirect() {
  const { isAuthenticated, isLoading, user } = useAuth();
  if (isLoading) return null; // wait for auth hydration to avoid a flash bounce
  if (!isAuthenticated) {
    return (
      <PublicLayout>
        <NotFound />
      </PublicLayout>
    );
  }
  return <Navigate to={roleHomeFor(user)} replace />;
}

/**
 * "/" — the public landing page for logged-out visitors; a signed-in user goes
 * straight to their role's home (and on to /onboarding if ProtectedRoute says so).
 */
function HomeRoute() {
  const { isAuthenticated, isLoading, user } = useAuth();
  if (isLoading) return null; // no landing-page flash for a returning user
  return isAuthenticated ? <Navigate to={roleHomeFor(user)} replace /> : <LandingPage />;
}

/**
 * Auth-aware chrome for the public legal / support / help pages. A signed-in
 * user keeps the full app shell — so following these links from the in-app
 * account menu never looks like a sign-out — while logged-out visitors get the
 * lightweight public chrome.
 */
function LegalLayout() {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return null; // wait for auth hydration to avoid a flash
  return isAuthenticated ? <AppLayout /> : <PublicLayout />;
}

export default function AppRoutes() {
  return (
    <Routes>
      {/* ── Public auth routes ── */}
      <Route element={<AuthLayout />}>
        <Route path={ROUTES.SIGN_IN} element={<SignIn />} />
        <Route path={ROUTES.SIGN_UP} element={<SignUp />} />
        <Route path={ROUTES.VERIFY_EMAIL} element={<VerifyEmail />} />
        <Route path={ROUTES.TWO_FACTOR_CHALLENGE} element={<TwoFactorChallenge />} />
        <Route path={ROUTES.FORGOT_PASSWORD} element={<ForgotPassword />} />
        <Route path={ROUTES.RESET_PASSWORD} element={<ResetPassword />} />
        <Route path={ROUTES.ACCEPT_INVITATION} element={<AcceptInvitation />} />
      </Route>

      {/* ── Admin login (standalone, no layout wrapper) ── */}
      <Route path={ROUTES.ADMIN_LOGIN} element={<AdminLogin />} />

      {/* ── Client login (standalone, no layout wrapper) ── */}
      <Route path={ROUTES.CLIENT_LOGIN} element={<ClientLogin />} />

      {/* ── Mandatory 2FA enrollment gate (authenticated, but no app chrome) ──
          Protected so unauthenticated hits bounce to login; rendered outside
          AppLayout so there is no sidebar/topbar to wander into. */}
      <Route path={ROUTES.SETUP_2FA} element={<ProtectedRoute><TwoFactorSetup /></ProtectedRoute>} />

      {/* ── Mandatory "set a new password" gate (temporary password from a
          super-admin; authenticated, no app chrome) ── */}
      <Route path={ROUTES.CHANGE_PASSWORD} element={<ProtectedRoute><ChangePasswordRequired /></ProtectedRoute>} />

      {/* ── First-run onboarding wizard (org owner; authenticated, no app chrome) ──
          ProtectedRoute pins a needs_onboarding owner here; the page itself
          bounces anyone else home. Outside AppLayout: no sidebar/topbar yet. */}
      <Route path={ROUTES.ONBOARDING} element={<ProtectedRoute><OnboardingWizard /></ProtectedRoute>} />

      {/* ── "Add another company" (one login, many organizations) ──
          Authenticated, internal roles only, rendered in the sign-up's AuthShell
          (no sidebar/topbar): creating a company is the same deliberate step as
          signing up, not a page inside the current workspace. */}
      <Route
        path={ROUTES.CREATE_ORGANIZATION}
        element={<ProtectedRoute><RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><CreateOrganization /></RoleGuard></ProtectedRoute>}
      />

      {/* ── Public pages (no auth, no app layout) ── */}
      <Route path={ROUTES.HOME} element={<HomeRoute />} />
      <Route path={ROUTES.PUBLIC_BOOKING} element={<BookingPage />} />
      <Route path={ROUTES.PUBLIC_DOCUMENT} element={<PublicDocumentView />} />
      <Route path={ROUTES.PUBLIC_FORM} element={<PublicFormView />} />
      <Route path={ROUTES.PUBLIC_QUOTE} element={<PublicQuoteView />} />
      <Route path={ROUTES.PUBLIC_INVOICE} element={<PublicInvoiceView />} />
      <Route path={ROUTES.PUBLIC_INBOX_FORM} element={<PublicInboxForm />} />
      {/* QR on printed employee ID cards → public validity check (no login). */}
      <Route path={ROUTES.PUBLIC_VERIFY_CARD} element={<VerifyCard />} />
      {/* TEMPORARY — public UI component gallery for the nexcrm-ui skill (no auth). Delete this route + its import. */}
      <Route path="/ui-kitchen-sink" element={<UiStyleguide />} />

      {/* ── Legal / support / help — public chrome when logged out, app shell when signed in ── */}
      <Route element={<LegalLayout />}>
        <Route path={ROUTES.PRIVACY_POLICY} element={<PrivacyPolicy />} />
        <Route path={ROUTES.TERMS_OF_SERVICE} element={<TermsOfService />} />
        <Route path={ROUTES.PARTNERS} element={<PartnersPage />} />
        <Route path={ROUTES.PUBLIC_SUPPORT} element={<ContactUs />} />
        <Route path={ROUTES.PUBLIC_HELP_CENTER} element={<HelpCenter isPublic />} />
      </Route>

      {/* ── Protected app routes ── */}
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        {/* Dashboard */}
        <Route path={ROUTES.DASHBOARD} element={<RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><Dashboard /></RoleGuard>} />
        {/* Legacy redirect — /dashboard/advanced was merged into /dashboard */}
        <Route path="/dashboard/advanced" element={<Navigate to={ROUTES.DASHBOARD} replace />} />


        {/* My Calendar — unified cross-module view */}
        <Route path={ROUTES.MY_CALENDAR} element={<RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><MyCalendar /></RoleGuard>} />
        {/* My Time — personal time-tracking hub, now a tab inside HR → Attendance.
            Legacy /my-time bookmarks redirect to its new home. */}
        <Route path={ROUTES.MY_TIME} element={<Navigate to={ROUTES.HR_MY_TIME} replace />} />

        {/* Sales hub */}
        <Route path={ROUTES.SALES_DASHBOARD} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><SalesDashboard /></RoleGuard>} />
        <Route path={ROUTES.SALES_TASKS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><SalesTasks /></RoleGuard>} />
        <Route path={ROUTES.SCHEDULING_PAGES} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><SchedulingPages /></RoleGuard>} />
        <Route path={ROUTES.SALES_SEQUENCES} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><SequenceList /></RoleGuard>} />
        <Route path={ROUTES.SALES_SEQUENCE_DETAIL} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><SequenceDetail /></RoleGuard>} />
        <Route path={ROUTES.SALES_EMAIL_TEMPLATES} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><EmailTemplates /></RoleGuard>} />
        <Route path={ROUTES.SALES_DOCUMENTS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><Documents /></RoleGuard>} />
        <Route path={ROUTES.SALES_REPORTING} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><Reporting /></RoleGuard>} />

        {/* Marketing hub — Campaigns, Email & Social, Ads, Forms, Brand Identity, Analytics (Events reuses /events) */}
        <Route path={ROUTES.MARKETING_CAMPAIGNS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><Campaigns /></RoleGuard>} />
        <Route path={ROUTES.MARKETING_CAMPAIGN_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><CampaignDetail /></RoleGuard>} />
        <Route path={ROUTES.MARKETING_ANALYTICS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><MarketingAnalytics /></RoleGuard>} />
        <Route path={ROUTES.MARKETING_INBOX} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><Inbox /></RoleGuard>} />
        <Route path={ROUTES.MARKETING_EMAIL_SOCIAL} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><EmailSocial /></RoleGuard>} />
        <Route path={ROUTES.MARKETING_ADS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><Ads /></RoleGuard>} />
        <Route path={ROUTES.MARKETING_AD_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><AdCampaignDetail /></RoleGuard>} />
        <Route path={ROUTES.MARKETING_FORMS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><Forms /></RoleGuard>} />
        <Route path={ROUTES.MARKETING_FORM_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><FormDetail /></RoleGuard>} />
        <Route path={ROUTES.MARKETING_BRAND} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><BrandIdentity /></RoleGuard>} />

        {/* Products hub */}
        <Route path={ROUTES.PRODUCTS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><ProductsPage /></RoleGuard>} />
        <Route path={ROUTES.INVENTORY} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><InventoryPage /></RoleGuard>} />
        <Route path={ROUTES.PRODUCT_QUOTATIONS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><QuotesPage /></RoleGuard>} />
        <Route path={ROUTES.QUOTE_NEW} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><QuoteBuilder /></RoleGuard>} />
        <Route path={ROUTES.QUOTE_EDIT} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><QuoteBuilder /></RoleGuard>} />
        <Route path={ROUTES.QUOTE_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><QuoteDetail /></RoleGuard>} />
        <Route path={ROUTES.PRODUCT_SUBSCRIPTIONS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><CustomerSubscriptionsPage /></RoleGuard>} />
        <Route path={ROUTES.SUBSCRIPTION_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><SubscriptionDetail /></RoleGuard>} />
        <Route path={ROUTES.PRODUCT_COUPONS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><CouponsPage /></RoleGuard>} />
        <Route path={ROUTES.PRODUCT_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><ProductDetails /></RoleGuard>} />

        {/* Calendar-feeding modules */}
        <Route path={ROUTES.MEETINGS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><MeetingList /></RoleGuard>} />
        <Route path={ROUTES.MEETING_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><MeetingDetails /></RoleGuard>} />
        <Route path={ROUTES.ANNOUNCEMENTS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><AnnouncementList /></RoleGuard>} />
        <Route path={ROUTES.ANNOUNCEMENT_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><AnnouncementDetails /></RoleGuard>} />
        <Route path={ROUTES.EVENTS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><EventList /></RoleGuard>} />
        <Route path={ROUTES.EVENT_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><EventDetails /></RoleGuard>} />

        {/* CRM */}
        <Route path={ROUTES.CRM_OVERVIEW} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><CrmOverview /></RoleGuard>} />
        <Route path={ROUTES.CONTACTS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><ContactList /></RoleGuard>} />
        <Route path={ROUTES.CONTACT_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><ContactDetails /></RoleGuard>} />
        <Route path={ROUTES.COMPANIES} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><CompanyList /></RoleGuard>} />
        <Route path={ROUTES.COMPANY_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><CompanyDetails /></RoleGuard>} />
        <Route path={ROUTES.LEADS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><LeadList /></RoleGuard>} />
        <Route path={ROUTES.LEAD_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><LeadDetails /></RoleGuard>} />
        <Route path={ROUTES.DEALS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><DealList /></RoleGuard>} />
        <Route path={ROUTES.DEAL_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><DealDetails /></RoleGuard>} />
        <Route path={ROUTES.SUB_DEAL_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><SubDealDetails /></RoleGuard>} />
        <Route path={ROUTES.CLIENTS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><ClientList /></RoleGuard>} />
        <Route path={ROUTES.CLIENT_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><ClientDetailsPage /></RoleGuard>} />

        {/* Projects & Tasks */}
        <Route path={ROUTES.PROJECTS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><ProjectList /></RoleGuard>} />
        <Route path={ROUTES.PROJECT_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><ProjectDetails /></RoleGuard>} />
        <Route path={ROUTES.TASKS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><TaskList /></RoleGuard>} />
        <Route path={ROUTES.TASK_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><TaskDetails /></RoleGuard>} />

        {/* Project Suite — contextual views (project selector + tab content) */}
        <Route path={ROUTES.PROJECT_MILESTONES} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><ProjectContextPage tabKey="milestones" /></RoleGuard>} />
        <Route path={ROUTES.PROJECT_ACTIVITIES} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><ProjectContextPage tabKey="activities" /></RoleGuard>} />
        <Route path={ROUTES.PROJECT_NOTES} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><ProjectContextPage tabKey="notes" /></RoleGuard>} />
        <Route path={ROUTES.PROJECT_UPDATES} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><ProjectContextPage tabKey="updates" /></RoleGuard>} />
        <Route path={ROUTES.PROJECT_TIMELOGS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><ProjectContextPage tabKey="timelogs" /></RoleGuard>} />

        {/* Support */}
        <Route path={ROUTES.TICKETS} element={<RoleGuard allowedRoles={ROLE_GROUPS.SUPPORT}><TicketList /></RoleGuard>} />
        <Route path={ROUTES.TICKET_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.SUPPORT}><TicketDetails /></RoleGuard>} />

        {/* Our Apps (subscriptions + credentials / Team Vault) — every internal role; ACL-filtered server-side */}
        <Route path={ROUTES.OUR_APPS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><SubscriptionsPage /></RoleGuard>} />
        <Route path={ROUTES.PARTNER_DASHBOARD} element={<RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><PartnerDashboard /></RoleGuard>} />
        <Route path={ROUTES.AGENCY} element={<RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><Agency /></RoleGuard>} />
        <Route path={ROUTES.AGENCY_ACCEPT} element={<RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><AgencyAccept /></RoleGuard>} />
        <Route path={ROUTES.OUR_APPS_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><VaultItemDetails /></RoleGuard>} />
        <Route path={ROUTES.KNOWLEDGE_BASE} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><KnowledgeBase /></RoleGuard>} />

        {/* Automation */}
        <Route path={ROUTES.AUTOMATION} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><AutomationList /></RoleGuard>} />
        <Route path={ROUTES.AUTOMATION_NEW} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><Suspense fallback={BuilderFallback}><WorkflowBuilder /></Suspense></RoleGuard>} />
        <Route path={ROUTES.AUTOMATION_BUILDER} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><Suspense fallback={BuilderFallback}><WorkflowBuilder /></Suspense></RoleGuard>} />
        <Route path={ROUTES.AUTOMATION_TEMPLATES} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><AutomationTemplates /></RoleGuard>} />
        {/* The classic form is retired — the visual builder is the single editor. The legacy
            /edit URL now opens the builder (it converts legacy automations on first save). */}
        <Route path={ROUTES.AUTOMATION_EDIT} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><Suspense fallback={BuilderFallback}><WorkflowBuilder /></Suspense></RoleGuard>} />
        <Route path={ROUTES.AUTOMATION_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><AutomationDetails /></RoleGuard>} />
        <Route path={ROUTES.AUTOMATION_LOGS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><AutomationRunHistory /></RoleGuard>} />

        {/* Finance */}
        <Route path={ROUTES.FINANCE_OVERVIEW} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><FinanceOverview /></RoleGuard>} />
        <Route path={ROUTES.FINANCE_CLIENT_POS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><FinanceClientPOs /></RoleGuard>} />
        <Route path={ROUTES.FINANCE_VENDOR_COSTS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><FinanceVendorCosts /></RoleGuard>} />
        <Route path={ROUTES.FINANCE_VENDOR_PAYMENTS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><FinanceVendorPayments /></RoleGuard>} />
        <Route path={ROUTES.FINANCE_INVOICES} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><FinanceInvoices /></RoleGuard>} />
        <Route path={ROUTES.FINANCE_INVOICE_VIEW} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><InvoiceDocument /></RoleGuard>} />
        <Route path={ROUTES.FINANCE_CLIENT_PAYMENTS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><FinanceClientPayments /></RoleGuard>} />
        <Route path={ROUTES.FINANCE_SUMMARY} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><FinanceSummary /></RoleGuard>} />

        {/* Billing hub */}
        <Route path={ROUTES.BILLING} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><BillingOverview /></RoleGuard>} />
        <Route path={ROUTES.BILLING_INVOICES} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><BillingInvoices /></RoleGuard>} />
        <Route path={ROUTES.BILLING_INVOICE_NEW} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><BillingInvoiceEditor /></RoleGuard>} />
        <Route path={ROUTES.BILLING_INVOICE_VIEW} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><BillingInvoiceView /></RoleGuard>} />
        <Route path={ROUTES.BILLING_INVOICE_EDIT} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><BillingInvoiceEditor /></RoleGuard>} />

        {/* AI Help */}
        <Route path={ROUTES.AI_HELP} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><AiHelp /></RoleGuard>} />

        {/* Client Portal */}
        <Route path={ROUTES.CLIENT_DASHBOARD} element={<RoleGuard allowedRoles={ROLE_GROUPS.CLIENT}><ClientDashboard /></RoleGuard>} />
        <Route path={ROUTES.CLIENT_PROJECTS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CLIENT}><ClientProjects /></RoleGuard>} />
        <Route path={ROUTES.CLIENT_PROJECT_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CLIENT}><ClientProjectDetails /></RoleGuard>} />
        <Route path={ROUTES.CLIENT_TICKETS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CLIENT}><ClientTickets /></RoleGuard>} />
        <Route path={ROUTES.CLIENT_TICKET_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CLIENT}><ClientTicketDetails /></RoleGuard>} />
        <Route path={ROUTES.CLIENT_DOCUMENTS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CLIENT}><ClientDocuments /></RoleGuard>} />

        {/* Organization Admin merged into HR Employees — list redirects, detail page still at /users/:id */}
        <Route path={ROUTES.USERS} element={<Navigate to={ROUTES.HR_EMPLOYEES} replace />} />
        <Route path={ROUTES.USER_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><EmployeeDetails /></RoleGuard>} />

        {/* Legacy redirects */}
        <Route path="/workflows" element={<Navigate to={ROUTES.AUTOMATION} replace />} />
        <Route path="/automations" element={<Navigate to={ROUTES.AUTOMATION} replace />} />
        <Route path="/employees" element={<Navigate to={ROUTES.HR_EMPLOYEES} replace />} />
        <Route path="/settings/organization-admin" element={<Navigate to={ROUTES.HR_EMPLOYEES} replace />} />
        <Route path="/client-dashboard/projects/:id" element={<Navigate to={ROUTES.CLIENT_DASHBOARD} replace />} />

        {/* HR Portal */}
        <Route path={ROUTES.HR_EMPLOYEES} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><HrEmployeeList /></RoleGuard>} />
        <Route path={ROUTES.HR_EMPLOYEE_ADD} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><HrEmployeeAdd /></RoleGuard>} />
        <Route path={ROUTES.HR_EMPLOYEE_DETAILS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><HrEmployeeDetails /></RoleGuard>} />
        <Route path={ROUTES.HR_LEAVES} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><LeaveList /></RoleGuard>} />
        <Route path={ROUTES.HR_LEAVE_TYPES} element={<Navigate to={`${ROUTES.SETTINGS}?tab=leaves&sub=types`} replace />} />
        <Route path={ROUTES.HR_SHIFT_ROSTER} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><ShiftRoster /></RoleGuard>} />
        <Route path={ROUTES.HR_SHIFT_ROSTER_BULK} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><BulkShiftAssign /></RoleGuard>} />
        <Route path={ROUTES.HR_ATTENDANCE} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><AttendanceList /></RoleGuard>} />
        {/* My Time — same Attendance page host, opened to all internal staff with the
            My Time tab preselected (non-admins see only that tab; no admin fetches). */}
        <Route path={ROUTES.HR_MY_TIME} element={<RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><AttendanceList initialView="my-time" /></RoleGuard>} />
        <Route path={ROUTES.HR_ATTENDANCE_MARK} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><MarkAttendance /></RoleGuard>} />
        <Route path={ROUTES.HR_HOLIDAYS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><HolidayList /></RoleGuard>} />
        <Route path={ROUTES.HR_DESIGNATIONS} element={<Navigate to={`${ROUTES.SETTINGS}?tab=designations`} replace />} />
        <Route path={ROUTES.HR_DEPARTMENTS} element={<Navigate to={`${ROUTES.SETTINGS}?tab=departments`} replace />} />
        <Route path={ROUTES.HR_GOALS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><GoalsList /></RoleGuard>} />
        <Route path={ROUTES.HR_MY_GOALS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><MyGoals /></RoleGuard>} />
        <Route path={ROUTES.HR_MY_DOCUMENTS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><MyDocuments /></RoleGuard>} />
        <Route path={ROUTES.HR_MY_LEAVES} element={<RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}><MyLeave /></RoleGuard>} />
        {/* Older signature-request emails deep-link here; the page now lives in My Documents. */}
        <Route path={ROUTES.HR_MY_APPOINTMENT_LETTER} element={<Navigate to={ROUTES.HR_MY_DOCUMENTS} replace />} />
        <Route path={ROUTES.HR_REVIEWS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><ReviewsList /></RoleGuard>} />
        <Route path={ROUTES.HR_REVIEW_EMPLOYEE_DETAIL} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><EmployeeReviewDetails /></RoleGuard>} />
        <Route path={ROUTES.HR_INCENTIVES} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><IncentivesList /></RoleGuard>} />
        <Route path={ROUTES.HR_INCENTIVE_EMPLOYEE_DETAIL} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><EmployeeIncentiveDetails /></RoleGuard>} />

        {/* Account management — admin only */}
        <Route path={ROUTES.MANAGE_USERS} element={<RoleGuard allowedRoles={ROLE_GROUPS.ORG_ADMIN}><ManageUsers /></RoleGuard>} />
        {/* Consolidated into Settings → Subscription; redirect old links there. */}
        <Route path={ROUTES.PLAN_AND_FEATURES} element={<Navigate to="/settings?tab=subscription" replace />} />
        <Route path={ROUTES.BILLING_AND_SUBSCRIPTION} element={<Navigate to="/settings?tab=subscription" replace />} />

        {/* In-app support — Privacy/Terms are now public (see PublicLayout group above) */}
        <Route path={ROUTES.SUPPORT} element={<Support />} />
        <Route path={ROUTES.SUPPORT_TICKETS} element={<SupportTickets />} />
        <Route path={ROUTES.SUPPORT_TICKET_DETAILS} element={<SupportTicketDetails />} />

        {/* Help Center — open to any signed-in user (articles filtered by audience server-side) */}
        <Route path={ROUTES.HELP_CENTER} element={<HelpCenter />} />

        {/* Notifications — every internal user */}
        <Route
          path={ROUTES.NOTIFICATIONS}
          element={
            <RoleGuard allowedRoles={ROLE_GROUPS.ALL_INTERNAL}>
              <NotificationsPage />
            </RoleGuard>
          }
        />

        {/* Settings — visible to all roles */}
        <Route path={ROUTES.SETTINGS} element={<Settings />} />
      </Route>

      {/* ── Super Admin panel (separate layout) ── */}
      <Route
        element={
          <ProtectedRoute>
            <RoleGuard allowedRoles={[ROLES.SUPER_ADMIN]}>
              <SuperAdminLayout />
            </RoleGuard>
          </ProtectedRoute>
        }
      >
        <Route path={ROUTES.SUPER_ADMIN_DASHBOARD} element={<SuperAdminDashboard />} />
        <Route path={ROUTES.SUPER_ADMIN_ORGANIZATIONS} element={<OrganizationsList />} />
        <Route path={ROUTES.SUPER_ADMIN_ORGANIZATION_DETAIL} element={<OrganizationDetail />} />
        <Route path={ROUTES.SUPER_ADMIN_AUDIT_LOG} element={<AuditLog />} />
        <Route path={ROUTES.SUPER_ADMIN_USERS} element={<SuperAdminUsers />} />
        <Route path={ROUTES.SUPER_ADMIN_SYSTEM_SETTINGS} element={<SystemSettings />} />
        <Route path={ROUTES.SUPER_ADMIN_SYSTEM_TICKETS} element={<SystemTickets />} />
        <Route path={ROUTES.SUPER_ADMIN_FEEDBACK} element={<FeedbackList />} />
        <Route path={ROUTES.SUPER_ADMIN_PARTNERS} element={<SuperAdminPartners />} />
        <Route path={ROUTES.SUPER_ADMIN_CONTACT_INQUIRIES} element={<ContactInquiries />} />
        <Route path={ROUTES.SUPER_ADMIN_ANNOUNCEMENTS} element={<SystemAnnouncements />} />
        <Route path={ROUTES.PLANS} element={<PlanList />} />
        <Route path={ROUTES.PLAN_DETAILS} element={<PlanDetails />} />
        <Route path={ROUTES.SUPER_ADMIN_HELP_ARTICLES} element={<HelpArticlesList />} />
        <Route path={ROUTES.SUPER_ADMIN_SECURITY} element={<SuperAdminSecurity />} />
      </Route>

      {/* Unknown route: authenticated → role home, otherwise → public 404 page */}
      <Route path="*" element={<NotFoundRedirect />} />
    </Routes>
  );
}
