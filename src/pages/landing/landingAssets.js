/**
 * Real product screenshots for the landing page, captured from a demo
 * workspace ("Brightwave Studio" — a fictional company) and saved as WebP.
 * Imported through Vite so they get hashed, cacheable URLs.
 *
 * Desktop captures are 1440×900 @2x; phone captures 390×844 @2x. To refresh
 * them: seed a demo org, sign in as its owner, and capture the routes below
 * headless (puppeteer, deviceScaleFactor 2).
 */
import dashboard from '../../assets/landing/dashboard.webp'; // /dashboard
import contacts from '../../assets/landing/contacts.webp'; // /contacts/:id
import pipeline from '../../assets/landing/pipeline.webp'; // /deals (Board view)
import project from '../../assets/landing/project.webp'; // /projects/:id
import gantt from '../../assets/landing/gantt.webp'; // /tasks (Gantt view)
import tickets from '../../assets/landing/tickets.webp'; // /tickets (metrics on)
import automation from '../../assets/landing/automation.webp'; // /automation/:id/builder
import finance from '../../assets/landing/finance.webp'; // /finance/overview
import hr from '../../assets/landing/hr.webp'; // /hr/employees
import reporting from '../../assets/landing/reporting.webp'; // /sales/reporting
import calendar from '../../assets/landing/calendar.webp'; // /my-calendar (month)
import quote from '../../assets/landing/quote.webp'; // /q/:token — what the customer sees
import portal from '../../assets/landing/portal.webp'; // /client-dashboard, signed in as a client
import signup from '../../assets/landing/signup.webp'; // /sign-up
import importShot from '../../assets/landing/import.webp'; // /contacts → ⋮ → Import (CSV)
import invite from '../../assets/landing/invite.webp'; // /onboarding, step 3 (Invite Team)
import phoneDashboard from '../../assets/landing/phone-dashboard.webp'; // /dashboard @ 390×844
import phoneContact from '../../assets/landing/phone-contact.webp'; // /contacts/:id @ 390×844
import phoneProject from '../../assets/landing/phone-project.webp'; // /projects/:id @ 390×844

export const SCREENSHOTS = {
  dashboard, contacts, pipeline, project, gantt, tickets, automation, finance, hr,
  reporting, calendar, quote, portal, signup, import: importShot, invite,
  phoneDashboard, phoneContact, phoneProject,
};

// Intrinsic sizes, so <img width/height> can reserve the box before the file
// arrives (no layout shift while the page loads). Desktop captures share one
// size; the exceptions are listed.
export const SCREENSHOT_SIZE = { width: 2880, height: 1800 };
export const PHONE_SIZE = { width: 780, height: 1688 };
const SIZES = {
  portal: { width: 2880, height: 1400 },
  phoneDashboard: PHONE_SIZE,
  phoneContact: PHONE_SIZE,
  phoneProject: PHONE_SIZE,
};

export const screenshotSize = (key) => SIZES[key] || SCREENSHOT_SIZE;
