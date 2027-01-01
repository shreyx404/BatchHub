# BatchHub — Task Breakdown

> **Version:** 1.8  
> **Last Updated:** 2026-12-01  

> **Status Legend:** ✅ Done · 🔲 Planned · 🚧 In Progress

---

## Phase 1: Foundation (Core Infrastructure)

- [x] **T-001** — Initialise Vite + React project with Tailwind CSS v4
- [x] **T-002** — Create design system in `index.css` (`@theme` tokens, typography, animations)
- [x] **T-003** — Set up Supabase client with graceful fallback (`supabase.js`)
- [x] **T-004** — Design and create database schema (`schema.sql`)
  - [x] Subjects table with UUID, name, code, colour
  - [x] Posts table with type enum, status enum, tags array, links JSONB, due_date
  - [x] Attachments table with cascade delete
  - [x] Performance indexes (type, status, subject, due_date, created_at, full-text search)
  - [x] RLS policies (public read for published, service role full access)
  - [x] Auto-update `updated_at` trigger
- [x] **T-005** — Create seed data (`seed.sql`)
- [x] **T-006** — Create demo data module (`demoData.js`) with relative dates
- [x] **T-007** — Define content types, statuses, and constants (`constants.js`)
- [x] **T-008** — Configure Vercel deployment (`vercel.json` — SPA rewrite, CSP, security headers)

---

## Phase 2: API Layer

- [x] **T-009** — Build centralised API module (`lib/api.js`)
  - [x] `fetchPosts()` with type, subject, search filters
  - [x] `fetchAllPosts()` for admin (all statuses)
  - [x] `fetchPost(id)` — single post with joins
  - [x] `fetchUpcomingDeadlines()` — future due_dates sorted ascending
  - [x] `createPost()`, `updatePost()`, `deletePost()`
  - [x] `fetchSubjects()`, `createSubject()`, `updateSubject()`, `deleteSubject()`
  - [x] `uploadFile()`, `createAttachment()`, `deleteAttachment()`
  - [x] Demo mode fallback for all functions
- [x] **T-010** — Build admin serverless function (`api/admin.js`)
  - [x] CORS handling with preflight support
  - [x] Rate limiting (in-memory, IP-based, 10/15min)
  - [x] Timing-safe password comparison
  - [x] Payload field whitelisting
  - [x] Action routing for all CRUD operations
- [x] **T-011** — Build full Discord webhook handler (`api/discord.js`)
  - [x] Raw body parsing (disabled default body parser)
  - [x] Ed25519 cryptographic signature verification (`tweetnacl`)
  - [x] Discord PING (`type: 1`) handshake response
  - [x] Discord Autocomplete (`type: 4`) for live subject search
  - [x] Full CRUD subcommands: `create`, `update`, `delete`, `pin`, `unpin`, `list`, `view`, `archive`, `publish`
  - [x] Discord attachment download & Supabase Storage upload pipeline
  - [x] Links parsing helper (`"Label | URL"`) and field reset handling (`"clear"`)
  - [x] Dark-aesthetic rich embed builder for post detail and list views
- [x] **T-012** — Create Discord command registration script (`scripts/register-discord-commands.js`)
  - [x] Nested subcommand structure under `/post`
  - [x] Autocomplete configuration for subjects
  - [x] Native attachment type configuration

---

## Phase 3: Custom Hooks

- [x] **T-013** — `usePosts(filters)` — posts with loading/error/refetch
- [x] **T-014** — `useUpcomingDeadlines()` — future deadlines
- [x] **T-015** — `usePost(id)` — single post fetch
- [x] **T-016** — `useSubjects()` — all subjects
- [x] **T-017** — `useAdmin()` — auth state management with server-side validation

---

## Phase 4: UI Components

### Layout

- [x] **T-018** — `Header` — sticky glass nav, logo, search toggle, admin link
- [x] **T-019** — `Footer` — simple footer

### UI Primitives

- [x] **T-020** — `Badge` — type badges and subject badges with colour coding
- [x] **T-021** — `SearchBar` — debounced search input
- [x] **T-022** — `FilterBar` — type and subject filter pills
- [x] **T-023** — `Modal` — reusable modal overlay
- [x] **T-024** — `LoadingState` / `LoadingSpinner` — skeleton loaders
- [x] **T-025** — `ErrorState` — error display with retry button
- [x] **T-026** — `EmptyState` — no results placeholder

### Post Components

- [x] **T-027** — `PostCard` — ledger-style card with diamond marker, hover glow, badges, due date, attachment count
- [x] **T-028** — `PostGrid` — responsive grid / list of PostCards
- [x] **T-029** — `DeadlineBanner` — horizontal scrollable deadline cards with urgency highlighting
- [x] **T-030** — `PinnedSection` — pinned posts container
- [x] **T-031** — `NoticesSection` — notices & important posts with highlighted border

### Admin Components

- [x] **T-032** — `AdminLogin` — password form with server-side validation
- [x] **T-033** — `AdminSidebar` — navigation sidebar with mobile collapse
- [x] **T-034** — `PostForm` — create/edit with Markdown preview, subjects, tags, links, attachments
- [x] **T-035** — `PostTable` — all posts list with status, type, edit/delete actions
- [x] **T-036** — `FileUploader` — drag-and-drop with 10 MB limit, file type icons
- [x] **T-037** — `SubjectManager` — CRUD interface for subjects with colour picker

---

## Phase 5: Pages & Routing

- [x] **T-038** — `App.jsx` — route definitions
- [x] **T-039** — `HomePage` — structured feed with all sections, search, filters
  - [x] Hero section with app name and tagline
  - [x] Deadline banner integration
  - [x] Structured view: Notices → Pinned → Deadline-sorted → General
  - [x] Flat filtered view when search/filters active
  - [x] Dynamic unpinning logic
- [x] **T-040** — `PostPage` — full post detail with Markdown, tags, links, attachments, share
- [x] **T-041** — `AdminPage` — protected admin with nested routes
  - [x] Dashboard with stats cards, quick actions, and embedded live "Student View" preview
  - [x] Create post route
  - [x] Edit post route (with data prefetch)
  - [x] Posts management route
  - [x] Subjects management route
- [x] **T-042** — `NotFoundPage` — 404 page

---

## Phase 6: Polish & Security

- [x] **T-043** — Implement dynamic unpinning for overdue posts
- [x] **T-044** — Add search input sanitisation (SQL wildcard escaping)
- [x] **T-045** — Add Markdown sanitisation (disallow script, iframe, object, embed)
- [x] **T-046** — Configure CSP and security headers in `vercel.json`
- [x] **T-047** — Add file upload path safety (UUID prefix + character sanitisation)
- [x] **T-048** — Add focus-visible outlines and ARIA labels for accessibility
- [x] **T-049** — Add staggered animations and micro-interactions
- [x] **T-050** — Create `.env.example` with documented variables
- [x] **T-051** — Write `README.md` with setup instructions
- [x] **T-052** — Fix timezone-shifting bug on post edit with `toLocalISOString` helper and add custom Publication Date support
- [x] **T-053** — Implement persistent 10-attempt, 24-hour lockout in `useAdmin.js` with live countdown timer in `AdminLogin.jsx`
- [x] **T-054** — Create client-side zero-dependency device fingerprinting utility (`src/lib/fingerprint.js`)
- [x] **T-055** — Integrate Cloudflare Turnstile bot verification (client widget + server verification in `api/admin.js`)
- [x] **T-056** — Add persistent global velocity rate limiting (30 failed attempts/day site-wide) via Supabase `admin_login_attempts` table
- [x] **T-057** — Enhance post sharing on `PostPage` with formatted text templating, native Web Share API, and clipboard copy fallback
- [x] **T-058** — Refine Cloudflare Turnstile anti-bot verification to login authentication ping actions, unblocking authenticated admin CRUD operations
- [x] **T-059** — Implement Vite dev server SSR middleware for `/api/admin` to execute serverless handler locally during `npm run dev`
- [x] **T-060** — Add flexible sorting controls in admin `PostTable` (default: Due Date Ascending, with Created Date option, Asc/Desc toggle, and floating posts with no deadlines to top)
- [x] **T-061** — Embed live "Student View" preview panel in Admin Dashboard home (`AdminPage.jsx`) mirroring homepage structured feed
- [x] **T-062** — Implement secure admin query actions (`getAllPosts`, `getPost`) via `/api/admin` to bypass public read RLS, enabling full access to archived and draft posts
- [x] **T-063** — Enhance admin dashboard overview with dedicated Archived stat card and deep-linking filter navigation
- [x] **T-064** — Add 1-click unarchive / restore action button (`ArchiveRestore`) and URL search params sync in `PostTable`
- [x] **T-065** — Fix mobile touch visibility for admin action buttons (`PostTable`, `SubjectManager`) and add explicit confirmation modal for archiving posts
- [x] **T-066** — Auto-archive expired posts: admin API action (`autoArchiveExpired`), Vercel daily cron (`api/cron/auto-archive.js` scheduled at `0 0 * * *` for Vercel Hobby plan compliance), and client-side trigger on admin dashboard load — archives published posts 24h after their `due_date`
- [x] **T-067** — Implement route-level code splitting using React `lazy()` and `Suspense` fallback in `App.jsx`
- [x] **T-068** — Conduct strict 0px border-radius design system audit across all UI components (Modals, Badges, Chips, Inputs, Buttons, Toasts, Cards)
- [x] **T-069** — Implement timing-safe SHA-256 password hash comparison in serverless `api/admin.js` to eliminate timing/length side-channel vulnerabilities
- [x] **T-070** — Unify file attachments and external resources into high-contrast direct Resource Links (`links` array) across post creation and view pages
- [x] **T-071** — Add global `Ctrl + K` / `Cmd + K` search keyboard shortcut and ESC modal dismiss for keyboard accessibility
- [x] **T-087** — Refine post share text template format (`*<Title>*\n\n_BatchHub :_ ->\n<Link>`) and establish mandatory system markdown documentation & Git push workflows
- [x] **T-088** — Update BatchHub brand icon and favicon assets across Header, Admin Sidebar, Admin Login, and HTML document metadata using custom graduate batch illustration
- [x] **T-089** — Float posts without deadlines to the very top in admin `PostTable` when sorting by Due Date (with secondary sorting by newest created date)
- [x] **T-090** — Comprehensive security hardening: Fail-closed & timing-safe authentication in auto-archive cron (`api/cron/auto-archive.js`), persistent serverless per-IP rate limiting via Supabase `admin_login_attempts` in `api/admin.js`, restricted CORS origin handling, and strict URL scheme sanitization (`https?://`, `mailto:`) in `PostPage` & `PostForm`
- [x] **T-091** — Set default status filter to 'published' in admin 'All Posts' section (`PostTable.jsx`) with URL parameter synchronization and explicit 'Total Posts' overview link (`/admin/posts?status=all`)
- [x] **T-080** — Calendar view for deadlines: Full-page `/calendar` route with multi-mode view switcher (`MONTH`, `WEEK`, `AGENDA`), 7-column monthly grid, 7-column weekly timetable (`CalendarWeekView`), chronological timeline agenda view (`CalendarAgendaView`), subject filter chips, today highlighting, urgency indicators (<24h red accents), selected-date inspector sidebar with resource links, upcoming-in-7-days agenda, dynamic week/month navigation, and `TODAY` snap-back. Admin dashboard calendar view at `/admin/calendar` with sidebar link. No new dependencies (uses existing `date-fns`).
- [x] **T-092** — Mobile and tablet optimization for Calendar View: Adaptive cell heights (`54px` mobile, `80px` tablet, `105px` desktop), compact event indicator dots on small screens with `+N` badge, mobile auto-scroll to inspector card on date selection, horizontal touch-momentum scrolling for week view, and full-width touch-scrollable filter chips.
- [x] **T-093** — High-contrast text resolution for active controls in Tailwind CSS v4: Added `--color-black` and `--color-white` tokens to `@theme` and explicit utility classes to ensure crisp black text on white backgrounds for active filter chips, `MONTH` / `WEEK` / `AGENDA` view mode buttons, and today's date badge.
- [x] **T-094** — Header layout refinement: Positioned the Calendar button on the top right between the Search icon and Admin Settings gear icon for ergonomic navigation.
- [x] **T-095** — Combined & due-time sorted selected date inspector in Calendar Sidebar: When a date is selected in Month or Week view, renders all deliverables for that day as full highlighted inspector cards sorted by due time (earliest to latest), with date banner and automatic de-duplication in the upcoming 7-day queue.
- [x] **T-096** — Faded-out theme for past & archived events in Calendar: Updated `fetchCalendarDeadlines` and Supabase RLS policy to query both `published` and `archived` events with due dates exclusively for the Calendar. Updated `CalendarGrid`, `CalendarWeekView`, `CalendarAgendaView`, and `CalendarSidebar` to render past and archived deliverables in an editorial faded-out theme with dedicated status badges (`ARCHIVED`, `PAST DUE`) and updated footer legends, while keeping homepage student feeds and standard filters clean.
- [x] **T-097** — Full-stack QA audit, bug fixes, and UX polish: Resolved `PostForm` undefined type emoji bug; added unmounted component cancellation guards to `useSubjects`, `useUpcomingDeadlines`, and `EditPostWrapper`; added error handling to admin stats; enforced strict 0px border-radius design system (switched color picker to diamond swatches, removed `rounded-lg` and `rounded-full` anomalies, fixed prose code radius); added subject-specific hover glow/accents to `PostCard` while preserving monochromatic baseline; added due date urgency styling to `PostPage`; synchronized HomePage filter & search state with URL parameters (`useSearchParams`); wired Calendar title/content/tags search; added modal focus trapping; updated ledger-style skeleton loading in `LoadingState`; and unified `APP_TAGLINE` usage in `Footer`.
- [x] **T-098** — Student view filtered feed sorting alignment: Standardized post sorting order when filtered by subjects, types, or search queries to match default view behavior (pinned posts first, deliverables sorted ascending by due date with earliest deadline first, and deliverables without due dates placed at the very end). Updated `HomePage.jsx` filtered sorting comparator, `api.js` (`fetchPosts` and `filterDemoPosts`), and safely accessed `import.meta.env` in `supabase.js`.
- [x] **T-099** — Admin Dashboard Calendar Past & Archived events visibility and status filtering: Enhanced `fetchCalendarDeadlines`, `/api/admin` `getCalendarDeadlines`, and `/api/calendar` to support options (`includeDrafts`, `status`). Added status filter controls (`All`, `Upcoming`, `Past Due`, `Archived`, `Drafts`) to `CalendarControls` and `AdminCalendar`. Upgraded `CalendarSidebar` with dedicated tabs (`Upcoming (7d)`, `Past/Archived`, `Drafts`) and direct Admin "Edit Post" shortcuts (`/admin/edit/:id`). Improved contrast and visual clarity across `CalendarGrid`, `CalendarWeekView`, and `CalendarAgendaView` with distinct status badges and updated legends.
- [x] **T-100** — Greyed out & subdued styling for past & archived events across Calendar views: Subdued past due and archived event cards across `CalendarGrid`, `CalendarWeekView`, `CalendarAgendaView`, and `CalendarSidebar` using muted tones (`opacity-40` to `opacity-55`, `#52525b` text, subdued borders, and muted badges) to clearly differentiate past/archived items and allow upcoming and urgent deliverables to prominently stand out, while preserving full hover illumination and interaction.
- [x] **T-101** — Streamlined Calendar Sidebar with single Upcoming Deadlines section: Removed the `PAST/ARCHIVED` tab and queue section from `CalendarSidebar.jsx`, keeping a clean dedicated "Upcoming (Next 7 Days)" deliverable feed.
- [x] **T-102** — Dedicated empty state when selecting dates without deadlines: Updated `CalendarSidebar.jsx` to show the full formatted date header (e.g. `Sunday, August 30, 2026`) along with a dedicated "No Deadlines Scheduled" message and clear selection button, distinctly separating empty date inspection from the default "Select a date" unselected prompt.
- [x] **T-103** — Full-stack automated test suite, security penetration suite, and bug resolution: Created zero-dependency automated test runner (`tests/runner.js`) and comprehensive suites (unit, dual-mode fallback, 5-layer admin security rate limiting, auto-archive cron, Ed25519 Discord webhook signature verification, device fingerprinting). Fixed Vite dev server API gap (`/api/calendar` & `/api/cron/auto-archive` middleware in `vite.config.js`), configured Rollup `manualChunks` optimization, fixed `includeDrafts` boolean logic in `lib/api.js`, added 401 token clearing to `adminRequest`, added datetime parse guards in `PostForm`, enhanced Web Share parameters in `PostPage`, and refined Discord link regex parser. Verified 35/35 passing automated tests and E2E browser flows.
- [x] **T-104** — Calendar Agenda View filter refinement: Excluded all past due (overdue) and archived deliverables from the Agenda view (`CalendarAgendaView.jsx`) for both Student and Admin views, guaranteeing a strictly forward-looking, actionable schedule. Updated subject count calculations to match visible items in Agenda mode and automatically streamlined status filters in `AdminCalendar.jsx` when in Agenda view.
- [x] **T-105** — Comprehensive Mobile & Tablet Optimization across entire application: Configured `viewport-fit=cover` and CSS safe-area insets (`pt-safe`, `pb-safe`), touch-action manipulation, and inertia touch-scrolling (`touch-scroll`). Enhanced responsive header search expansion and touch targets (≥40–44px); optimized Homepage hero typography, negative-margin horizontal scrolling for filter chips and deadline banner; improved PostCard touch padding and PostPage responsive readability; refined CalendarControls wrapping and view switchers; optimized Admin sidebar drawer with ESC listener and safe-area padding; added responsive 2/3/5-column dashboard stats grid; made PostTable status filters touch-scrollable with mobile action buttons; added mobile-stacked link editors and sticky bottom submit bar in PostForm; and refined diamond swatch touch targets in SubjectManager. Verified with 36/36 automated tests and visual browser testing at mobile (390x844) and tablet (768x1024) viewports.
- [x] **T-106** — Calendar Agenda View Independent Contained Scroll & Sticky Date Headers: Bounded `CalendarAgendaView` scrolling to an independent, viewport-constrained container (`overflow-y-auto`, `overscroll-y-contain`, `max-h-[calc(100dvh-200px)]`) preventing entire-page scroll creep. Added sticky date group headers (`sticky top-0 bg-[var(--color-bg)]/95 backdrop-blur-md`) for smooth chronological navigation, pinned `CalendarSidebar` with independent scrolling (`xl:sticky xl:top-0`), and constrained AdminPage viewport shell (`h-dvh max-h-dvh overflow-hidden`). Verified in Admin and Public calendar views with browser subagent and 36/36 passing automated tests.
- [x] **T-107** — Default Selected Date to TODAY for Student & Admin Calendar: Initialized `selectedDate` state to today's date key (`format(new Date(), 'yyyy-MM-dd')`) in `CalendarPage.jsx` and `AdminCalendar.jsx`. Automatically highlights today's cell/column in Month and Week views and loads today's deliverables/empty inspection card directly in the sidebar on initial page visit.
- [x] **T-108** — PostForm Admin Enhancements (Tags Removal, Pin Duration & Dynamic Unpinning, Rearrangable Links): Removed Tags input section from `PostForm.jsx` so administrators no longer need to manage tags on posts while safely preserving legacy tags on existing posts. Added Pin Duration controls with presets (`Indefinite`, `Until Due Date`, `24 Hours`, `3 Days`, `1 Week`, `2 Weeks`, and `Custom Date`) with live formatted expiration feedback. Added `pinned_until TIMESTAMPTZ` column to `supabase/schema.sql`, whitelisted in `api/admin.js`, and integrated with dynamic unpinning in `src/lib/api.js`. Added rearrangable links in `PostForm.jsx` with index badges (`01`, `02`), accessible `Move Up` / `Move Down` buttons, and HTML5 drag-and-drop reordering. Updated `PostTable.jsx` to render pin expiration badges, and added automated unit tests in `tests/unit/api.test.js` (38/38 passing).
- [x] **T-109** — Remove publication date & time across student and admin views: Removed "Publication Date & Time" input field from `PostForm.jsx`, consolidating the row into a clean Due Date & Status pair. Removed `Posted: ...` timestamp from `PostTable.jsx` rows, `PostCard.jsx` feed cards, and `PostPage.jsx` detail header meta, keeping focus strictly on post badges, content, and deliverable deadlines. Verified with 38/38 passing unit tests and end-to-end browser subagent inspections.
- [x] **T-110** — Student-Facing Past Events & Deliverables Archive Page (`/archive`): Built dedicated full-page archive explorer for students to discover, search (`Ctrl + K`), filter (by content type and subject), and sort (Recent, Oldest, Due Date, A → Z) past events, expired deadlines, and completed assignments. Leveraged existing public RLS policy (`status IN ('published', 'archived')`) requiring zero backend schema adjustments. Created `useArchivePosts` custom hook with client-side sorting algorithms, `ArchiveSortBar` component with active styling and result count, `ArchivePage` full view, `/archive` lazy route in `App.jsx`, Archive icon navigation in `Header.jsx` with active route indicator, `ARCHIVE_SORT_OPTIONS` in `src/lib/constants.js`, and expanded archived demo fixtures in `src/lib/demoData.js`. Verified with 39/39 passing automated tests and browser UI verification.
- [x] **T-111** — "Editorial Elevated" UI Refinement & Mobile/Tablet Ergonomics: Comprehensive UI upgrade preserving the dark editorial identity while significantly elevating visual depth, rhythm, and information design. Implemented multi-tier surface elevation ladder (`#000000`, `#050505`, `#0A0A0A`, `#111111`, `#141414`), warm amber accent tokens (`--color-amber: #D4A574`, `--color-amber-dim`, `--color-amber-glow`), and oversized serif typography (`--text-6xl`, Playfair Display up to 80px desktop). Redesigned `HomePage` hero with subtle film grain overlay, thin amber rule, small-caps tracked tagline, and live stats counter (`LIVE` pulse, active deliverables, subjects). Upgraded `DeadlineBanner` with large typographic countdown cards (`DD:HH:MM`) with live ticking timer (`useCountdown`) and count-pulse animations. Introduced Bento grid layouts in `NoticesSection` and `PinnedSection` (lead item 2-column span with amber accents). Implemented continuous ledger timeline in `PostGrid` (`gap-0`). Elevated `PostCard` typography, amber hover glow, diamond pulse on urgent deadlines, and created date display. Differentiated `ArchivePage` with historical atmospheric styling (muted serif heading, subtle opacity). Enriched `Footer` with quick navigation links (Home, Calendar, Archive) with amber hover states and personality signature. Fully optimized and verified across mobile (375px), tablet (768px), and desktop (1536px) with 39/39 automated tests and zero build errors.
- [x] **T-081** — Dark / Light Theme Toggle & Editorial Paper Light Mode: Implemented complete dual-theme system honoring BatchHub's "Editorial Elevated" aesthetic. Built `ThemeContext.jsx` with persistent theme state (`'dark' | 'light' | 'system'`), `localStorage` persistence under `batchhub_theme`, dynamic system preference detection, and automated browser `<meta name="theme-color">` updates (`#050505` dark, `#F8F7F4` light). Added zero-flicker anti-flash script in `index.html` executing before DOM render. Expanded `index.css` with calibrated light mode tokens (`#F8F7F4` editorial linen background, `#FFFFFF` card surfaces, `#181716` deep charcoal typography, `#DCD7CE` hairline rules, and `#A86A24` amber ink with WCAG AAA/AA contrast). Built sharp `ThemeToggle.jsx` with rotating Sun/Moon micro-animations and square corners. Integrated toggle in main `Header.jsx`, `AdminPage.jsx` header bar, and `AdminLogin.jsx` screen. Updated `CalendarControls.jsx`, `CalendarGrid.jsx`, `CalendarWeekView.jsx`, `CalendarAgendaView.jsx`, `CalendarSidebar.jsx`, `FilterBar.jsx`, `ArchiveSortBar.jsx`, and `PostForm.jsx` to use dynamic theme variables and dedicated event chip classes. Verified end-to-end with zero build errors and browser subagent recording.
- [x] **T-112** — High-Contrast Text & Action Button Fix for Dual-Theme System: Resolved critical light-mode contrast defect where active filter pills, view switcher buttons (`MONTH`), calendar day cells (`09`), and primary action buttons (`+ New Post`, `+ New Deadline`) rendered as solid black blocks with unreadable black-on-black text due to Tailwind CSS v4 arbitrary CSS variable text property ambiguities. Replaced fragile inline arbitrary text utilities with bulletproof, first-class `.btn-primary` and `.badge-inverse` utility classes in `index.css` with cascading child color and SVG stroke enforcement. Updated `AdminPage`, `AdminCalendar`, `CalendarControls`, `CalendarGrid`, `CalendarWeekView`, `CalendarAgendaView`, `CalendarSidebar`, `FilterBar`, `ArchiveSortBar`, `PostTable`, `PostForm`, `SubjectManager`, `AdminLogin`, `PostPage`, and `NotFoundPage`. Verified with 39/39 passing automated tests and visual browser subagent screenshots in both Light and Dark modes.
- [x] **T-113** — Top Header College Study Material Button & Dynamic Admin Settings: Added a permanent button in the top navigation header positioned directly between **Archive** and the **Theme toggle**, linking students to the batch's centralized Google Drive repository (`https://drive.google.com/drive/folders/1MukhwWiRG7CTsOmi2a__buSqKY_HcQXy?usp=drive_link`). Created the `app_settings` table in Supabase (`schema.sql` with public read RLS and service-role write) and seeded default `college_material_url` in `seed.sql`. Added `DEFAULT_COLLEGE_MATERIAL_URL` and `SETTING_KEYS` in `constants.js`, and `DEMO_SETTINGS` in `demoData.js`. Implemented `fetchSetting`, `updateSetting`, `fetchCollegeMaterialUrl`, and `updateCollegeMaterialUrl` in `lib/api.js`. Added `getSetting` and `updateSetting` serverless actions in `api/admin.js` with field whitelisting and URL validation. Created `useCollegeMaterial.js` custom hook with module-level caching and cross-component custom event reactivity. Built `SettingsManager.jsx` admin interface (`/admin/settings`) with URL input, live URL validation, "Test Link" action, "Reset to Default" action, and real-time header placement preview. Added Settings link to `AdminSidebar.jsx` and Quick Action card to `AdminPage.jsx`. Verified with 45/45 passing automated unit & security tests, successful production build, and browser verification recording.
- [x] **T-114** — Dedicated Calendar Page Search & Top Bar Search Icon Removal: Removed the redundant search icon and expandable search input from the global top bar (`Header.jsx`) across all pages, simplifying the top navigation actions to Academic Calendar, Archive, College Study Material (Google Drive), Theme Toggle, and Admin Settings. Added a prominent, dedicated `SEARCH` button in `CalendarControls.jsx` within the action toolbar alongside `TODAY` and the View Mode switcher. Designed an expandable, responsive in-page search bar with auto-focus, live match count badge (`X matches`), quick clear `(X)` button, dismiss `Close` button, `Escape` key handler, and global `Ctrl+K` / `Cmd+K` keyboard shortcut support. Enhanced `CalendarPage.jsx` post filtering to search across deliverable titles, markdown content, tags, subject names, and subject codes. Verified with 45/45 passing automated tests, zero build errors, and verified with visual browser subagent testing.
- [x] **T-115** — Light Theme Optimization for Calendar Sidebar & Urgent Deliverables: Calibrated light mode design tokens in `index.css` for high readability (`--color-text-muted: #4A4640`, `--color-text-dim: #7A756D`, `--color-border: #D5CFBF`, `--color-border-light: #C2BAAA`, `--color-surface-hover: #DDD8CE`, light `.day-cell-selected` amber tint, and crisp light urgent/draft event chip borders and backgrounds). Replaced hardcoded dark hex colors in `CalendarSidebar.jsx` with dynamic CSS variables and dual-mode Tailwind variants (`dark:`), ensuring post descriptions, inspector cards, countdown badges (`⏳ In Xh`), and status pills (`URGENT`, `DRAFT`, `PAST DUE`, `ARCHIVED`) are fully legible in light theme. Added an urgent assignment demo fixture due today (`post-today` with `getTodayDeadline(23, 59)`) in `src/lib/demoData.js` to enable immediate visual testing of urgent chips, countdowns, and inspector cards in both themes. Verified with 45/45 automated tests and end-to-end browser subagent validation.
- [x] **T-116** — High-Contrast White Text for Urgent Deliverables in Calendar: Enhanced urgent deadline event chips (`.event-chip-urgent`, `CalendarGrid`, `CalendarWeekView`) to use crisp, bright white text (`#FFFFFF`) and `#FECACA` countdown text on dark red urgent backgrounds (`#180D0D` with `#EF4444` border) in dark mode. Added `@custom-variant dark (&:where([data-theme="dark"], [data-theme="dark"] *, .dark, .dark *));` in `index.css` for Tailwind CSS v4 selector-based theme matching.
- [x] **T-117** — Comprehensive Mobile & Tablet Layout Optimization for Calendar & Navigation: Replaced cramped 840px horizontal scrolling in `CalendarWeekView` on mobile & tablet portrait (< 1024px) with a sleek full-width 7-day selector strip (`grid grid-cols-7`) and vertical day-by-day timetable showing full-width cards, clear status badges, and comfortable touch targets (≥40–44px). Redesigned `CalendarControls` toolbar on mobile into a clean, un-wrapped 2-row layout (Row 1: Date Navigator + TODAY button; Row 2: View Mode Switcher + SEARCH button). Removed nested scroll trapping in `CalendarAgendaView` on mobile/tablet (`max-h-none overflow-visible lg:overflow-y-auto lg:max-h-[calc(100dvh-200px)]`). Refined `Header.jsx` icon sizes and spacing for 360px phones. Verified on desktop (1280x800), tablet (768x1024), and mobile (390x844).
- [x] **T-118** — Public Notes Gallery (Folder View): Build full-page `/notes` gallery linking to externally-hosted HTML study notes. Implement a folder-based UI where subjects act as folders. Clicking a folder navigates to the subject's notes (`/notes?subject=...`). Includes global debounced search overriding folders.
- [x] **T-119** — Admin Notes Manager: Build `/admin/notes` dashboard to CRUD notes (title, subtitle, subject, external URL). Enforce strict URL scheme validation (`http://`, `https://`). Integrated with `api/admin.js` serverless function and dual-mode memory fallback.
- [x] **T-120** — Notes Database Infrastructure: Create `notes` table in `supabase/schema.sql` with public read RLS, trigger-updated timestamp, and cascade-null subject relationships.
- [x] **T-121** — Fix Modal Focus Stealing & Input Cursor Jumping in Admin Dashboard: Resolved critical UX issue where typing in modal form fields (Title, Subtitle, URL, Tags in `NotesManager`, and Name/Code in `SubjectManager`) caused the cursor to lose focus or jump erratically to the Close button or trigger button. Stored `onClose` callback in a ref (`onCloseRef`) so inline handler references do not trigger effect cleanup and re-runs on every keystroke. Scoped the autofocus lifecycle strictly to `[isOpen]` transitions, prevented focus-stealing if an active element already exists inside the modal, prioritized explicit `[autofocus]` elements before general buttons in DOM queries, and enhanced form submissions with `<form onSubmit=...>` semantics and functional state updaters. Verified with 45/45 automated unit & security tests and end-to-end browser subagent recording.
- [x] **T-122** — Subject Notes Folder Ascending Title Sorting: Configured notes inside each subject's folder to automatically sort according to Title name in ascending order (A → Z) using natural alphanumeric comparison (`localeCompare` with `numeric: true`, `sensitivity: 'base'`). Applied both in the data layer (`fetchNotes` in `src/lib/api.js` for Supabase and demo mode) and in the UI layer (`NotesPage.jsx` via `sortedNotes` memoization). Expanded sample demo notes fixtures across subjects in `demoData.js` and added automated unit tests in `api.test.js` (47/47 passing).
- [x] **T-123** — Admin Dashboard Notes Subject Folders & Contextual Creation: Restructured `/admin/notes` from a flat list into a subject-folder-first interface mirroring the student gallery. Displays subject folder cards with live note counters, subject code badges, and quick-add actions. Allows administrators to navigate into individual subject folders with breadcrumbs and back navigation (`/admin/notes?subject=...`), pre-selects the active subject when creating notes inside a folder, displays alphabetical title-sorted notes with edit/delete/open actions, supports uncategorized notes handling, and includes instant global cross-subject search. Verified with browser subagent recording and 47/47 passing automated tests.
- [x] **T-124** — Admin Login Back to Home Navigation: Added a dedicated "← Back to BatchHub" navigation link (`<Link to="/">`) positioned in the top-left corner of the `AdminLogin.jsx` authentication screen with `ArrowLeft` icon, mobile-responsive label ("Back" on mobile, "Back to BatchHub" on desktop), and warm amber hover accent, eliminating dead-end navigation and allowing students and users to return effortlessly to the main homepage.
- [x] **T-125** — 24-Hour Auto-Archive Hardening & Self-Healing Expiration: Resolved defect where posts whose deadline passed > 24 hours ago lingered on the homepage student feed due to unconfigured `CRON_SECRET` on Vercel and lack of query-level cutoff filtering. Enforced the 24-hour expiration cutoff (`AUTO_ARCHIVE_CUTOFF_MS = 24h`) in `src/lib/api.js` (`fetchPosts` and `filterDemoPosts`), immediately excluding expired posts from the published feed and mapping them to `archived` for `/archive` and `/calendar` views. Upgraded `api/cron/auto-archive.js` to authorize Vercel internal cron scheduler (`x-vercel-cron: 1`), `ADMIN_PASSWORD`, and `CRON_SECRET`. Added opportunistic database self-healing via `api/calendar.js` (`?autoArchive=1`), `api/admin.js` (`getAllPosts`), and `HomePage.jsx` mount effect. Added unit & security tests with 50/50 passing automated tests.
- [x] **T-126** — End-to-End Performance & Responsiveness Optimization: Reduced serverless round trips in `api/admin.js` and `api/calendar.js` by reusing module-level Supabase clients, combining persistent IP + global rate-limit queries into a single lookup, caching warm verified sessions for authenticated CRUD actions, scoping login attempt writes/cleanup strictly to `__ping` logins, and moving opportunistic auto-archive writes out of the read hot path unless expired posts are detected. Added composite database indexes to `supabase/schema.sql`. Built client-side SWR cache, in-flight deduplication, and domain event synchronization (`src/lib/cache.js`) across `src/lib/api.js` and all data hooks (`usePosts`, `usePost`, `useSubjects`, `useNotes`, `useCalendar`). Eliminated duplicate `HomePage` and `AdminDashboard` queries, added optimistic UI updates in `PostTable`, `SubjectManager`, and `NotesManager`, removed render-loop `useScrollReveal` observers, replaced continuous animated SVG grain with static texture, tightened entrance/stagger animations, lazy-loaded Turnstile solely inside `AdminLogin.jsx`, and injected Supabase `<link rel="preconnect">` hints in `vite.config.js`. Verified with 56/56 passing automated tests and clean production build.
- [x] **T-077** — PWA Support with Offline Caching (Service Worker): Added Web App Manifest (`public/manifest.webmanifest`) with standalone display, app shortcuts (`/calendar`, `/notes`, `/archive`), and existing brand icons; custom Service Worker (`public/sw.js`) with versioned precache, network-first SPA navigation shell fallback, network-first Supabase REST GET offline cache, stale-while-revalidate static assets/fonts, and strict `/api/*` bypass; production SW registration with seamless `SKIP_WAITING` updates in `src/main.jsx`; iOS/Android PWA meta tags in `index.html`; and `Service-Worker-Allowed` + `no-cache` headers plus `worker-src 'self'` / `manifest-src 'self'` CSP updates in `vercel.json`.
- [x] **T-082** — Bulk Post Operations in Admin (`PostTable.jsx`): Added `bulkUpdatePosts` and `bulkDeletePosts` actions in `api/admin.js`, dual-mode helpers in `src/lib/api.js`, and bulk cache patchers in `src/lib/cache.js`. Upgraded `PostTable.jsx` with per-row checkboxes, Select All toggle, sticky bulk action bar (Publish, Archive, Delete, Clear), optimistic UI updates with rollback, and confirmation modals for bulk archive/delete.
- [x] **T-083** — Post Scheduling (Publish at a Future Date): Added `publish_at TIMESTAMPTZ` column and partial index in `supabase/schema.sql`; whitelisted `publish_at` in `api/admin.js`; added automatic scheduled-post publishing in `api/cron/auto-archive.js` and `api/admin.js` (`getAllPosts`) alongside future `publish_at` feed exclusion in `src/lib/api.js`; added optional Schedule Publish Date & Time picker with live auto-publish notice in `PostForm.jsx`; and rendered `Scheduled:` amber badges on draft rows in `PostTable.jsx`.
- [x] **T-084** — Supabase Realtime Subscriptions for Live Feed Updates: Built `src/hooks/useRealtimeSync.js` listening to `postgres_changes` across `posts`, `subjects`, `notes`, and `app_settings` with 350ms debounced SWR cache invalidation and `notifyCache` dispatch; mounted once in `App.jsx`; added `wss://*.supabase.co` to CSP `connect-src` in `vercel.json`; and documented optional `supabase_realtime` publication SQL in `supabase/schema.sql`.
- [x] **T-085** — Export Posts as PDF or CSV from Admin: Created zero-dependency `src/lib/exportPosts.js` with `buildPostsCsv` / `exportPostsToCSV` (UTF-8 BOM, RFC-4180 escaping, CSV formula-injection mitigation) and `exportPostsToPDF` (CSP-safe printable Editorial HTML report with HTML-entity escaping). Added CSV and PDF export buttons to `PostTable.jsx` exporting selected posts or the active filtered view.
- [x] **T-086** — Subject-Wise Archive / History Page: Upgraded `ArchivePage.jsx` with a `Timeline` / `By Subject` view mode switcher synced to URL (`?view=subjects`), subject archive folder cards with color markers, codes, and item counts (plus General/Uncategorized grouping), and drill-down breadcrumb navigation into each subject's chronological archive history.
- [x] **T-074** — Push Notifications for New Posts & Approaching Deadlines: Added `push_subscriptions` table with RLS and auto-update trigger in `supabase/schema.sql`; upgraded `public/sw.js` (`v2`) with `push` and safe same-origin `notificationclick` handlers; created public serverless endpoint `api/notifications.js` (and Vite dev middleware) for VAPID config discovery and subscription CRUD (`subscribe`, `updatePreferences`, `unsubscribe`) with strict endpoint/preference validation; documented optional VAPID env vars in `.env.example`; added `src/lib/notifications.js` pure helpers and browser/SW/PushManager delivery layer; built `src/hooks/useNotifications.js` wiring live Realtime new-post alerts and periodic approaching-deadline reminders with deduplication; created sharp `0px` Editorial Elevated `src/components/ui/NotificationToggle.jsx` modal integrated into `Header.jsx` with amber active indicator, granular toggles, lead-time selector (`6h`, `12h`, `24h`, `48h`), and test alert action; and added unit & API tests in `tests/unit/notifications.test.js` (72/72 passing). Removed `T-078` (Email digest for weekly summaries) from backlog.
- [x] **T-127** — Self-Hosted Webfonts & CSP/SW Font Fix: Fixed mobile/Brave fallback fonts caused by the Service Worker intercepting Google Fonts requests while `vercel.json` CSP `connect-src` excluded `fonts.googleapis.com` and `fonts.gstatic.com`. Added `https://fonts.googleapis.com https://fonts.gstatic.com` to `connect-src` and `'self'` to `font-src` in `vercel.json`; fixed `public/sw.js` (`v3`) to precache `/fonts/*.woff2` and return `Response.error()` instead of `undefined` when offline/uncached; self-hosted latin variable `.woff2` files for `Inter`, `Playfair Display` (normal & italic), and `JetBrains Mono` under `public/fonts/`; replaced external Google Fonts `<link>` tags in `index.html` with `<link rel="preload">` hints; and registered `@font-face` rules plus `'JetBrains Mono'` as the primary `--font-mono` family in `src/index.css`. Verified with clean production build and 72/72 passing automated tests.

---

## Future Tasks (Backlog)

_No pending backlog tasks._
