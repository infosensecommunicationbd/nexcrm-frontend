# NexCRM — Navigation System Guide

## Navigation System Overview

The sidebar navigation follows a **HubSpot-style two-panel architecture**:

1. **Primary sidebar** — a fixed left rail showing top-level modules (full viewport height)
2. **Secondary panel** — a floating submenu dropdown that appears beside the primary sidebar when a module group is clicked

This behavior is consistent in **both collapsed and expanded** sidebar modes.

### Component Architecture

```
src/layouts/sidebar/
├── index.js              ← Re-export entry point
├── Sidebar.jsx           ← Primary sidebar rail + state orchestration
├── SecondaryPanel.jsx    ← Floating submenu dropdown (portal-rendered)
└── icons.jsx             ← SVG icon paths and reusable icon components

src/config/navigation/
├── index.js              ← Composes modules, exports helpers
├── roleGroups.js         ← Shared role-group arrays (CRM, ADMIN, etc.)
└── modules/
    ├── dashboard.js      ← Dashboard direct link
    ├── crm.js            ← CRM group (Overview, Contacts, Companies, Leads, Deals, Clients)
    ├── projects.js       ← Project Suite group (Projects, Tasks, Milestones, …)
    ├── support.js        ← Support group (Tickets, Knowledge Base)
    ├── automation.js     ← Automation group (Automations, Templates, Run History)
    ├── hr.js             ← HR Portal group (Employees, Leaves, Attendance, …)
    ├── admin.js          ← Admin group (Users, AI Help)
    ├── client.js         ← Client Portal direct link
    └── settings.js       ← Settings (footer)
```

---

## Two-Panel Navigation Behavior

### CRITICAL DESIGN RULES — DO NOT CHANGE

These rules define the current navigation behavior. Future developers must follow them exactly unless an intentional redesign is approved.

> 1. Clicking a module group opens a **floating secondary dropdown panel** — never inline accordion children.
> 2. The secondary panel has **no header and no close button** — just the item list.
> 3. The secondary panel is **positioned at the Y coordinate of the clicked button** — not from the top of the viewport.
> 4. The secondary panel is **content-height** — it wraps its items tightly with no empty space below the last item.
> 5. There is a **6px gap** between the primary sidebar edge and the secondary panel.
> 6. The secondary panel has **fully rounded corners** (`rounded-xl`) on all four sides.
> 7. This behavior is **identical in both collapsed and expanded sidebar modes**.

### Visual Layout

```
[ Primary Sidebar ]  6px  [ Secondary Panel ]
   full height        gap    content-height
    white bg                   white bg
   border-r               border + rounded-xl
                              + shadow-lg
```

### Primary Sidebar (Sidebar.jsx)

- Fixed left rail (`position: fixed`), full viewport height
- White background with `border-r border-slate-200`
- **Collapsed mode** (`3.75rem` wide): icon-only rail
- **Expanded mode** (`15rem` wide): icon + label + chevron for groups
- Three item types rendered:
  - `PrimaryDirectLink` — for `type: 'direct'` items (Dashboard, Client Portal) — navigates on click
  - `PrimaryGroupButton` — for `type: 'group'` items (CRM, Projects, etc.) — opens secondary panel on click
  - Footer items (Settings) — rendered in a separate bottom section
- Bookmarks section shown at top if any items are bookmarked
- Active module highlighted with `bg-primary-50 text-primary-700`
- Chevron rotates 90° when the group's panel is open
- Z-index: 30

### Secondary Panel (SecondaryPanel.jsx)

- Portal-rendered floating dropdown
- **Positioned at the Y coordinate** of the clicked module button (captured via `getBoundingClientRect()` on click)
- **6px gap** from sidebar edge: `left: calc(sidebarWidth + 6px)`
- **Content-height**: auto-sizes to items, no empty space below
- **Max-height**: `calc(100vh - 16px)` with internal scroll for long lists
- **Auto-clamp**: if the panel would overflow the viewport bottom, it shifts upward automatically
- **Fully rounded**: `rounded-xl` on all four corners
- **Border + shadow**: `border border-slate-200 shadow-lg`
- **No header, no close button** — just a `<nav>` with the item list inside `py-1.5` padding
- **Close behavior**: click outside panel+sidebar, press Escape, or navigate to a route
- **Slide-in animation**: `animate-slide-in-left` (defined in `index.css`)
- Z-index: 40

#### Panel item states:

| State | Styling |
|-------|---------|
| Default | `text-slate-700 hover:bg-slate-50 hover:text-primary-600` |
| Active (current route) | `text-primary-700 bg-primary-50 font-medium` |
| Coming Soon | `text-slate-400` with "Soon" badge, still clickable (goes to ComingSoonPage) |
| Bookmarked | Amber bookmark icon visible; hover reveals bookmark toggle on non-bookmarked items |

### Interaction Flow

1. User clicks "CRM" in primary sidebar
2. Secondary panel appears **aligned to CRM button**, showing: Overview, Contacts, Companies, Leads, Deals, Clients
3. User clicks "Contacts" in secondary panel
4. App navigates to `/contacts`, panel closes automatically
5. "CRM" remains highlighted in primary sidebar (active route detection via `isPathInGroup()`)
6. Clicking "CRM" again while panel is open closes the panel (toggle behavior)
7. Clicking a different group (e.g. "HR Portal") switches the panel content and repositions it

### State Management (in Sidebar.jsx)

| State | Type | Purpose |
|-------|------|---------|
| `activePanel` | `string \| null` | ID of the open group, `'bookmarks'`, or `null` |
| `panelTop` | `number` | Y coordinate (px) of the clicked button for panel positioning |
| `bookmarks` | `string[]` | Array of bookmarked paths, persisted in localStorage |

---

## Source of Truth

| Concern                | File                                  |
|------------------------|---------------------------------------|
| Navigation tree        | `src/config/navigation/modules/*.js`  |
| Role groups            | `src/config/navigation/roleGroups.js` |
| Route path constants   | `src/constants/routes.js`             |
| UI label strings       | `src/constants/labels.js`             |
| Role slug enum         | `src/constants/roles.js`              |
| Route-Component map    | `src/routes/AppRoutes.jsx`            |
| Sidebar UI             | `src/layouts/sidebar/`                |
| Icon SVG paths         | `src/layouts/sidebar/icons.jsx`       |

---

## Nav Item Schema

Every navigation item follows this shape:

```js
{
  id:         String,       // Unique identifier (e.g. 'contacts', 'hr-leaves')
  label:      String,       // Display text in sidebar
  icon:       String,       // Icon key from icons.jsx ICON_PATHS map
  path:       String,       // Route path (use ROUTES constant)
  roles:      Array|String, // Role slugs array, or 'all'
  type:       String,       // 'direct' | 'group' | 'footer'
  order:      Number,       // Sort order for top-level items
  children:   Array,        // (groups only) Array of child nav items
  comingSoon: Boolean,      // If true, renders with "Soon" badge
}
```

- **Group items** (`type: 'group'`) — no `path`, clicking opens secondary panel with `children`
- **Direct items** (`type: 'direct'`) — has `path`, navigates immediately on click
- **Footer items** (`type: 'footer'`) — rendered below the scrollable area (e.g. Settings)

---

## Adding a New Page

When you add a new page to an existing module:

1. **Add route constant** in `src/constants/routes.js`
2. **Add nav item** to the relevant module file in `src/config/navigation/modules/`
3. **Add route** in `src/routes/AppRoutes.jsx` with the correct `RoleGuard`
4. **Add label** in `src/constants/labels.js` if the page title is new
5. **Add icon** if new, add its SVG path to `ICON_PATHS` in `src/layouts/sidebar/icons.jsx`

### Example: Adding "Reports" to CRM

```js
// 1. routes.js
CRM_REPORTS: '/crm/reports',

// 2. src/config/navigation/modules/crm.js — add to children array
{ id: 'crm-reports', label: 'Reports', icon: 'BarChart', path: ROUTES.CRM_REPORTS, roles: ROLE_GROUPS.CRM },

// 3. AppRoutes.jsx
<Route path={ROUTES.CRM_REPORTS} element={<RoleGuard allowedRoles={ROLE_GROUPS.CRM}><CrmReports /></RoleGuard>} />

// 4. labels.js
CRM_REPORTS: 'Reports',
```

---

## Adding a New Module

When creating an entirely new top-level module:

1. **Create module nav config** — new file in `src/config/navigation/modules/mymodule.js`
2. **Import and add** the module in `src/config/navigation/index.js` (add to the NAVIGATION array)
3. **Add all route constants** in `routes.js`
4. **Add all routes** in `AppRoutes.jsx`
5. **Add labels** in `labels.js`
6. **Create page components** in `src/pages/mymodule/`
7. **Create service** in `src/services/mymoduleService.js`

### Module nav config template

```js
import { ROLE_GROUPS } from '../roleGroups';
import { ROUTES } from '../../../constants/routes';

export default {
  id: 'mymodule',
  label: 'My Module',
  icon: 'IconName',
  roles: ROLE_GROUPS.ADMIN,
  type: 'group',
  order: 7,
  children: [
    { id: 'mymodule-list', label: 'Items', icon: 'List', path: ROUTES.MY_MODULE, roles: ROLE_GROUPS.ADMIN },
    { id: 'mymodule-settings', label: 'Settings', icon: 'Settings', path: ROUTES.MY_MODULE_SETTINGS, roles: ROLE_GROUPS.ADMIN },
  ],
};
```

---

## Role-Based Visibility

Navigation visibility is controlled at two levels:

1. **Group level** — the `roles` on the top-level item determines if the entire group appears in the primary sidebar
2. **Child level** — each child has its own `roles`, so mixed-permission groups work correctly

The sidebar uses `getVisibleNavigation(userRole)` to filter the tree. Empty groups (all children hidden) are automatically removed.

### Role groups (defined once in `roleGroups.js`)

| Group          | Roles                                                |
|----------------|------------------------------------------------------|
| `CRM`          | super-admin, admin, sales, employee                  |
| `SUPPORT`      | super-admin, admin, support-agent, employee          |
| `ADMIN`        | super-admin, admin                                   |
| `ALL_INTERNAL` | super-admin, admin, sales, support-agent, employee   |
| `CLIENT`       | client                                               |

Never duplicate these arrays — always import `ROLE_GROUPS`.

---

## Active State Behavior

- **Primary sidebar**: a group button is highlighted (`bg-primary-50 text-primary-700`) if:
  - The current route belongs to any of its children (via `isPathInGroup()`), OR
  - Its secondary panel is currently open
- **Secondary panel**: the specific child item matching the current route gets `bg-primary-50 text-primary-700 font-medium`
- On page refresh, the correct parent module is highlighted automatically — the panel is closed but the parent stays active
- The secondary panel closes on navigation but the primary active highlight persists

---

## Hidden Routes

Some routes should NOT appear in the sidebar:

- **Detail pages** (e.g. `/contacts/:id`, `/projects/:id`) — accessed via list page links
- **Form pages** (e.g. `/automation/new`, `/automation/:id/edit`) — accessed via buttons
- **Sub-pages** (e.g. `/hr/shift-roster/bulk`, `/hr/attendance/mark`) — accessed from parent page
- **Legacy redirects** (e.g. `/workflows` → `/automation`)

These are defined in `AppRoutes.jsx` only.

---

## Coming Soon Items

Items marked with `comingSoon: true` in the nav config:
- Render with a "Soon" badge and muted `text-slate-400` styling in the secondary panel
- Still clickable — navigate to the `ComingSoonPage` placeholder (`src/pages/common/ComingSoonPage.jsx`)
- Have a corresponding route in `AppRoutes.jsx` pointing to `ComingSoonPage`

When the feature is built, remove `comingSoon: true` from the nav item and update the route to point to the real component.

> **Rule**: Never mark a nav item as `comingSoon` if the feature already exists somewhere in the app
> (e.g. as a tab inside a detail page). Use the **Contextual Navigation** pattern below instead.

---

## Contextual Navigation (Project-Aware Submenu Items)

Some sidebar items reference content that lives inside a parent entity's detail page
(e.g. "Milestones" is a tab inside Project Details). These are called **contextual nav items**.

Instead of marking them "Coming Soon", they use the `ProjectContextPage` wrapper
(`src/pages/projects/ProjectContextPage.jsx`) which provides:

1. **Project selector** — if no project context exists, shows a full-page searchable project picker
2. **Project context bar** — once a project is selected, shows the project name/status with a "Switch Project" dropdown
3. **Tab content** — renders the same tab component used in Project Details (e.g. `MilestonesTab`, `ActivityTab`)

> **Files note:** Project files are not a contextual nav item. All file/document
> uploads flow through the unified **Documents** module (the Documents tab in
> Project Details, backed by `RecordDocuments` → `documentsService`).

### How It Works

```
User clicks "Milestones" in sidebar
  → navigates to /projects/milestones
  → ProjectContextPage checks localStorage for last project
  → if found: loads project, renders MilestonesTab
  → if not: shows project selector, user picks one, then renders MilestonesTab
```

The URL stays at `/projects/milestones` so the sidebar active state highlights correctly.

### Current Contextual Items

| Sidebar Item | Route | Tab Key | Tab Component |
|-------------|-------|---------|---------------|
| Milestones | `/projects/milestones` | `milestones` | `MilestonesTab` |
| Activities | `/projects/activities` | `activities` | `ActivityTab` |
| Notes | `/projects/notes` | `notes` | `NotesTab` |
| Updates | `/projects/updates` | `updates` | `UpdatesTab` |
| Time Logs | `/projects/timelogs` | `timelogs` | `TimeLogsTab` |

### Adding a New Contextual Item

1. Create or reuse a tab component in `src/pages/projects/tabs/`
2. Add it to the `TAB_CONFIG` map in `ProjectContextPage.jsx`
3. Add route in `routes.js` and `AppRoutes.jsx` using `<ProjectContextPage tabKey="yourKey" />`
4. Add nav item to the relevant module config — do NOT set `comingSoon: true`

### Project Context Storage

- Last-selected project ID is stored in `localStorage` as `nexcrm_last_project_id`
- When navigating to any contextual item, this stored ID is auto-loaded
- Users can switch projects at any time via the "Switch Project" dropdown
- Viewing a project via Project Details also makes it the contextual default

### Design Rules for Contextual Items

- The URL must stay at the nav item's route (e.g. `/projects/files`) — never redirect
- The sidebar active state must highlight both the parent group and the child item
- The project context bar must always show which project is active
- The project selector must be searchable and show project status
- Never show a blank page — always show either the selector or the tab content

---

## Non-Contextual Feature Pages

Some sidebar items link to standalone pages that don't depend on a parent entity:

| Item | Route | Page Component |
|------|-------|----------------|
| Knowledge Base | `/knowledge-base` | `KnowledgeBase` — searchable article/category browser |
| Run History | `/automation/logs` | `AutomationRunHistory` — execution logs for all automations |

These are regular nav items with their own route and page component.
If a feature exists but has no data yet, the page should show a meaningful empty state
rather than a "Coming Soon" placeholder.

---

## Developer Checklist

Before merging any new feature, verify:

- [ ] Route constant added to `src/constants/routes.js`
- [ ] Route added to `src/routes/AppRoutes.jsx` with correct `RoleGuard`
- [ ] Nav item added to appropriate module in `src/config/navigation/modules/`
- [ ] If intentionally hidden from sidebar, documented in "Hidden Routes" section
- [ ] Permission/role group applied correctly
- [ ] Icon selected and added to `ICON_PATHS` in `src/layouts/sidebar/icons.jsx` if new
- [ ] Label added to `src/constants/labels.js`
- [ ] `order` property set for correct sidebar position
- [ ] No duplicate `id` values in nav config
- [ ] No duplicate route paths
- [ ] Secondary panel verified in **collapsed** sidebar mode
- [ ] Secondary panel verified in **expanded** sidebar mode
- [ ] Secondary panel is **content-height** (no empty space below items)
- [ ] Secondary panel is **positioned at clicked button** (not top of viewport)
- [ ] Secondary panel has **no header and no close button**
- [ ] Secondary panel has **6px gap** from sidebar and **rounded-xl** corners
- [ ] Active state correct — parent module and child item highlighted
- [ ] If feature exists as a tab inside a detail page, use contextual navigation — not `comingSoon`
- [ ] If item is contextual, verify project selector and "Switch Project" flow work
- [ ] No fake "Soon" labels on features that already exist

---

## Current Sidebar Structure

```
Dashboard                          (direct link)

CRM                                (group → secondary panel)
├── Contacts
├── Companies
├── Leads
├── Deals
└── Clients                        (CRM client management for internal users)

Project Suite                      (group → secondary panel)
├── Projects
├── Tasks
├── Milestones                     (contextual → project selector + MilestonesTab)
├── Activities                     (contextual → project selector + ActivityTab)
├── Notes                          (contextual → project selector + NotesTab)
├── Updates                        (contextual → project selector + UpdatesTab)
└── Time Logs                      (contextual → project selector + TimeLogsTab)

Support                            (group → secondary panel)
├── Tickets
└── Knowledge Base                 (standalone page)

Automation                         (group → secondary panel)
├── Automations
├── Templates
└── Run History                    (standalone page)

HR Portal                          (group → secondary panel)
├── Employees
├── Leaves
├── Attendance
├── Shift Roster
├── Holidays
├── Departments
└── Designations

Admin                              (group → secondary panel)
├── Users
└── AI Help

─────────────────────────────────
Settings                           (footer, direct link)
```

Client users see only three direct links and **Settings**:

```
Dashboard                          (direct link, /client-dashboard)
Projects                           (direct link, /client/projects)
Support Tickets                    (direct link, /client/tickets)
─────────────────────────────────
Settings                           (footer, direct link)
```

These are individual `type: 'direct'` items in the primary sidebar — no secondary panel needed since clients have only 3 nav items.

### Client Auth
- Client login: `/client/login` — separate login page for client-role users
- Staff login: `/sign-in` — internal users (includes link to client portal login)
- Accept invitation: `/accept-invitation?token=xxx` — sets password and creates client account
- Unauthenticated visits to `/client/*` routes redirect to `/client/login` (not staff login)
- Non-client users who try the client login are signed out and shown an error
- Disabled clients (`disabled_at` set) are blocked at the backend login endpoint

### Client Portal Security Rules

| Rule | Enforcement |
|------|-------------|
| Clients cannot access internal pages (CRM, HR, etc.) | `RoleGuard` with role-specific `allowedRoles` |
| Internal users cannot access client portal pages | `RoleGuard` allows only `CLIENT` role |
| Clients only see assigned projects | Backend: `project_clients` pivot query |
| Clients only see relevant tickets | Backend: `client_user_id` OR `project_id` in assigned projects |
| Client project details respect `access_level` | Backend conditionally includes `updates`/`tasks` |
| Internal notes hidden from clients | `TicketResource` checks `isClientRequest()` |
| Quick-add (+), AI assistant, notifications hidden for clients | `TopHeader` checks `isClient` flag |
| Disabled clients cannot log in | `AuthService` checks `disabled_at` before issuing token |

### Client Portal Developer Checklist

When adding client-visible features:
- [ ] Backend query filters by `project_clients` pivot or `client_user_id`
- [ ] No internal-only fields exposed (check Resource classes)
- [ ] Route wrapped with `RoleGuard allowedRoles={ROLE_GROUPS.CLIENT}`
- [ ] Empty state shown when no projects assigned ("Ask your provider to assign a project")
- [ ] `access_level` respected for conditional content (status_only vs status_and_updates vs status_updates_and_tasks)
- [ ] No edit/delete controls exposed to clients

---

## Project Team Members vs Client Access

The Project Details Members tab has two distinct sections:

### Team Members
- **Purpose**: Internal staff collaborating on project work
- **Table**: `project_members` (pivot: `project_id`, `user_id`, `role`)
- **Roles**: `project_owner`, `project_manager`, `team_member`
- **Who can add**: Admins, project managers, project owners
- **Effect on tasks**: Project members appear first in task assignment dropdown (labeled "Team")
- **Backend**: `ProjectMemberController` — CRUD at `/projects/{id}/members`

### Client Access
- **Purpose**: External client-portal users viewing project status/updates
- **Table**: `project_clients` (pivot: `project_id`, `user_id`, `access_level`, `permission_level`)
- **Access levels**: `status_only`, `status_and_updates`, `status_updates_and_tasks`
- **Permission levels**: `view_only` through `full_collaboration`
- **Backend**: `ProjectClientController` — CRUD at `/projects/{id}/clients`

These are intentionally separate. Do not merge them. A person could theoretically be both a team member and have client access, but this should be an explicit decision.

### Client Assignment Flow (Assign Client vs Invite Client)

**Assign Client** — for existing CRM clients:
1. Open Project Details → Members tab → "Assign Client"
2. Dropdown shows clients from `/api/clients` (CRM client list), excluding already-assigned and disabled
3. Select client, set access level + permission level
4. Backend saves to `project_clients` pivot via `ProjectClientController::store`
5. Client immediately sees the project in their portal (no extra step)

**Invite Client** — for new clients not yet in the system:
1. Open Project Details → Members tab → "Invite Client"
2. Enter name, email, company, access level
3. If email matches existing user → auto-links via pivot
4. If new → creates `project_invitations` record with token
5. Client accepts invitation at `/accept-invitation?token=xxx`, creates account, gets linked

**Key data source note**: The client dropdown uses `clientService.getAll()` (the CRM `/api/clients` endpoint), NOT the employee endpoint. The employee endpoint excludes clients by design.

---

## CSS Dependencies

The secondary panel slide-in animation is defined in `src/index.css`:

```css
@keyframes slide-in-left {
  from { transform: translateX(-12px); opacity: 0; }
  to   { transform: translateX(0);     opacity: 1; }
}
.animate-slide-in-left {
  animation: slide-in-left 0.15s ease-out;
}
```

Do not remove this — the secondary panel references the `animate-slide-in-left` class.
