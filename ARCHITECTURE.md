# BatchHub — Architecture Document

> **Version:** 1.9  
> **Last Updated:** 2027-01-01

---

## 1. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        VERCEL (Hosting)                         │
│                                                                 │
│  ┌───────────────────────┐    ┌──────────────────────────────┐  │
│  │   Static Frontend     │    │   Serverless Functions (/api) │  │
│  │   (Vite + React SPA)  │    │                              │  │
│  │                       │    │  ┌────────────┐              │  │
│  │  • HomePage           │    │  │ admin.js   │ ← Admin CRUD │  │
│  │  • CalendarPage (Lazy)│    │  │            │   + Auth      │  │
│  │  • ArchivePage (Lazy) │    │  └────────────┘              │  │
│  │  • NotesPage (Lazy)   │    │  ┌────────────┐              │  │
│  │  • PostPage (Lazy)    │    │  │ calendar.js│ ← Calendar   │  │
│  │  • AdminPage (Lazy)   │    │  ┌────────────┐              │  │
│  │  • NotFoundPage (Lazy)│    │  │ discord.js │ ← Webhook     │  │
│  │                       │    │  │            │   + Sig       │  │
│  │  Reads via anon key / ┼───►│  └────────────┘   Verify     │  │
│  │  public endpoints     │    │                              │  │
│  │                       │    │                              │  │
│  │  Archived posts read  │    │                              │  │
│  │  directly via RLS     │    │                              │  │
│  └───────────────────────┘    └──────────┬───────────────────┘  │
│                                          │                      │
└──────────────────────────────────────────┼──────────────────────┘
```

- **Multi-Semester Support:** `subjects.semester` (`1–12`, nullable) tags academic subjects per semester while `app_settings` (`active_semester`) drives default subject scoping on `HomePage`, `CalendarPage`, and `NotesPage` via `useActiveSemester.js`. Past semesters remain fully accessible through semester filter strips in `ArchivePage` and `NotesPage` without deleting historical posts or notes.
- **CSP-Compliant Theme Initialization:** Pre-hydration theme detection lives in external `public/theme-init.js` rather than an inline `<script>`, maintaining strict `script-src 'self'` CSP with zero FOUC.

### 2.1 Student Reading Posts

```
Student Browser
    │
    ▼
React App (client)
    │  Uses VITE_SUPABASE_ANON_KEY
    ▼
Supabase PostgREST API
    │  RLS Policy: SELECT WHERE status IN ('published', 'archived')
    ▼
PostgreSQL (posts + subjects joined)
    │
    ▼
Response → Client-side processing:
    • Dynamic unpinning (posts with expired pinned_until duration or overdue due_date lose is_pinned)
    • Re-sorting (pinned first, then by created_at)
    • Categorisation into sections (notices, pinned, deadline-sorted, general)
```

### 2.1a Student Reading Archived Posts (/archive)

```
Student Browser (/archive)
    │
    ▼
React App (client - useArchivePosts)
    │  Uses VITE_SUPABASE_ANON_KEY (fetchPosts({ status: 'archived', type, subjectId, search }))
    ▼
Supabase PostgREST API
    │  RLS Policy: SELECT WHERE status IN ('published', 'archived')
    ▼
PostgreSQL (posts + subjects joined WHERE status = 'archived')
    │
    ▼
Response → Client-side multi-criteria sorting:
    • 'newest': updated_at DESC (most recently archived)
    • 'oldest': updated_at ASC
    • 'due-date': due_date DESC (most recent deliverables first)
    • 'title-az': title ASC
```

### 2.2 Admin Authentication & Operations

```
Admin Browser (Login Flow)
    │  1. Generates device fingerprint (canvas + WebGL + hardware)
    │  2. Solves Cloudflare Turnstile invisible challenge
    │  3. Sends password + fingerprint + Turnstile token with action: '__ping'
    ▼
Vercel Serverless Function / Local Vite Dev Middleware (api/admin.js)
    │  1. Layer 1: Per-IP rate limit check (10 attempts / 24h lockout)
    │  2. Layer 2: Per-device fingerprint check (10 attempts / 24h lockout)
    │  3. Layer 3: Cloudflare Turnstile token validation on login (anti-bot)
    │  4. Layer 4: Global rate limit check (>30 failed attempts/24h site-wide)
    │  5. Layer 5: Timing-safe SHA-256 hash comparison (crypto.timingSafeEqual)
    │  6. Logs attempt to Supabase (admin_login_attempts table)
    │  7. Returns session authorization confirmation
    ▼
Admin Browser (Authenticated Operations Flow: create/update/delete)
    │  Sends Authorization: Bearer <token> + { action, payload }
    ▼
Vercel Serverless Function / Local Vite Dev Middleware (api/admin.js)
    │  1. Rate limiter & Bearer token verification
    │  2. Payload field whitelisting (pick())
    │  3. Action routing (switch/case)
    ▼
Supabase (via Service Role Key — bypasses RLS)
    │
    ▼
PostgreSQL mutation (INSERT / UPDATE / DELETE)
    │  Trigger: updated_at auto-set on UPDATE
    ▼
Response → Admin UI updates (or lockout countdown if rate-limited)
```

### 2.3 Discord Bot Post Management Flow

```
Discord Server
    │  User runs /post subcommand (create, update, delete, pin, unpin, list, view, archive, publish)
    ▼
Discord API
    │  POST to Interactions Endpoint URL (type 2 command or type 4 autocomplete)
    ▼
Vercel Serverless Function (api/discord.js)
    │  1. Read raw stream body (bodyParser disabled)
    │  2. Cryptographic Ed25519 signature verification (tweetnacl)
    │  3. If PING (type 1) → Return PONG (type 1)
    │  4. If Autocomplete (type 4) → Query Supabase subjects table with ilike search → Return choices
    │  5. If Command (type 2) → Route to subcommand handler:
    │     ├── create: Insert post + parse links
    │     ├── update: Update post fields + parse links (support "clear" reset keyword)
    │     ├── delete: Delete post from Supabase
    │     ├── pin / unpin: Update is_pinned boolean
    │     ├── list: Query recent posts with optional type/status filter → Return overview embed
    │     ├── view: Query post with joins (subjects) → Return rich formatted embed
    │     └── archive / publish: Update post status
    ▼
Supabase (via Service Role Key)
    │  Executes PostgreSQL operations
    ▼
Discord Client receives instant formatted response or rich embed
```

### 2.4 Resource Links Flow

```
Admin configures labeled links in PostForm (e.g. G-Drive, Classroom, PDF, GitHub)
    │
    ▼
Payload stored in posts.links (JSONB: [{ label, url }])
    │
    ▼
Rendered on PostPage as high-contrast actionable link cards with external domain icons
```

### 2.5 College Study Material Link Flow

```
Student clicks College Study Material icon (between Archive & Theme toggle in Header)
    │
    ▼
Reads active URL from useCollegeMaterial() hook (defaulting to batch Google Drive folder)
    │
    ▼
Opens centralized Google Drive / vault directly in a secure new tab (target="_blank" rel="noopener noreferrer")
    │
    ▲ (Dynamic admin update)
Admin changes URL in /admin/settings → api/admin updateSetting → Supabase app_settings table
    │
    ▼
Cross-component event sync (batchhub_material_url_changed) immediately updates mounted Header
```

### 2.6 Notes Gallery & Admin Subject Folders Flow

```
Student View (/notes)
    │  1. Renders Subject Folders Grid (<FolderCard> × N) with live note counts
    │  2. Clicking a folder navigates to /notes?subject=...
    │  3. Notes rendered sorted alphabetically by Title ascending (A → Z)
    ▼
Admin View (/admin/notes)
    │  1. Renders Subject Folders Grid with note counts, subject codes, and quick-add actions
    │  2. Clicking a folder navigates to /admin/notes?subject=...
    │  3. Contextual "+ Add Note" button automatically pre-selects the active subject folder
    │  4. Admin saves note → POST /api/admin (createNote) → Supabase notes table
    ▼
Supabase notes Table
    │  Columns: id, title, subtitle, subject_id, url, tags, sort_order, created_at, updated_at
    ▼
Response → UI updates immediately in active folder and updates folder counter on back navigation
```

---

## 3. Frontend Architecture

### 3.1 Component Tree

```
<BrowserRouter>
└── <App>                          // Route definitions (lazy routes + Suspense fallback)
    ├── <HomePage>                 // "/" — Main student feed (Editorial Elevated)
    │   ├── <Header>               // Sticky nav: logo, calendar link, archive link, college material drive link, theme toggle, search toggle, admin link

    │   ├── Compact Intro Strip    // Small-caps tagline & inline live stats counter (sr-only h1; branding in Header)
    │   ├── Search & Filter Row    // Single 40px row: <SearchBar> (Ctrl+K) + compact <FilterBar> floating menu (Type + Subject) + <ActiveFilterChips>
    │   ├── <DeadlineBanner>       // Typographic countdown cards (DD:HH:MM) with live ticking & pulse
    │   ├── <NoticesSection>       // Bento grid layout (lead notice 2-col span), amber accent borders
    │   │   └── <PostCard> × N
    │   ├── <PinnedSection>        // Bento grid layout for pinned posts
    │   │   └── <PostCard> × N
    │   ├── <PostGrid>             // Continuous ledger timeline view (gap-0)
    │   │   └── <PostCard> × N
    │   └── <Footer>               // Editorial signature, quick navigation (Home/Calendar/Archive) with amber hovers
    │
    ├── <CalendarPage> (Lazy)      // "/calendar" — Full-page academic deadlines calendar
    │   ├── <Header>               // Sticky nav with active Calendar link
    │   ├── <CalendarControls>     // 3-tier full-width controls: nav + TODAY | view mode + SEARCH | bordered filter strip (semester-grouped Subject select & optional Status chips)
    │   ├── <CalendarGrid>         // 7-column monthly grid with urgency indicators (<24h red badges) [Month View]
    │   ├── <CalendarWeekView>     // 7-column weekly timetable with horizontal touch scrolling [Week View]
    │   ├── <CalendarAgendaView>   // Chronological timeline view grouped by date with sticky date headers and contained independent scroll (active upcoming deadlines only) [Agenda View]
    │   ├── <CalendarSidebar>      // Sticky selected date inspector (all posts combined & time-sorted) + upcoming 7 days queue
    │   └── <Footer>
    │
    ├── <ArchivePage> (Lazy)       // "/archive" — Full-page past & archived events browser
    │   ├── <Header>               // Sticky nav with active Archive link
    │   ├── Compact Utility Bar    // Uniform 40px row(s): <SearchBar>, Filters toggle (active count badge), <ArchiveSortBar> (<select>), Timeline | By Subject switcher
    │   ├── Active Filter Strip    // Quiet removable filter chips (shown only when collapsed with active filters)
    │   ├── Collapsible Panel      // On-demand Type, Subject, and Semester (shown when >1 sem or URL-active) filter chips
    │   ├── <PostGrid>             // Matching archived posts (or Subject Archives grid / EmptyState); count inside section divider
    │   │   └── <PostCard> × N
    │   └── <Footer>
    │
    ├── <NotesPage> (Lazy)         // "/notes" — Study notes gallery with Folder View
    │   ├── <Header>               // Sticky nav with active Notes link
    │   ├── <SearchBar>            // Debounced text input (Ctrl+K shortcut)
    │   ├── Folder Grid            // <FolderCard> × N (Subject Folders)
    │   ├── Subject View           // <NoteCard> × N (sorted by Title ascending A→Z) + Back Button
    │   └── <Footer>
    │
    ├── <PostPage> (Lazy)          // "/post/:id" — Full post detail
    │   ├── <NavBar>               // Back navigation
    │   ├── <Badge> × N            // Type + Subject badges
    │   ├── <ReactMarkdown>        // Rendered content
    │   ├── Links / Resources list
    │   ├── Share action           // Web Share API + clipboard fallback
    │   └── <Footer>
    │
    ├── <AdminPage> (Lazy)         // "/admin/*" — Protected dashboard
    │   ├── <AdminLogin>           // Password gate (Turnstile protected, back navigation link to home "/")
    │   ├── <AdminSidebar>         // Navigation sidebar (Dashboard, Create, Posts, Subjects, Calendar, Settings)
    │   └── Nested routes:
    │       ├── <AdminDashboard>   // "/admin" — Active-semester chip + stats (active subject count) + quick actions + Student View preview
    │       ├── <PostForm>         // "/admin/create" — Full-width 2-col xl+ editor (Edit/Split/Preview Markdown + links | sticky Details/Status, Schedule, Pin, actions)
    │       ├── <EditPostWrapper>  // "/admin/edit/:id" — Edit post
    │       │   └── <PostForm>
    │       ├── <PostTable>        // "/admin/posts" — All posts list (status tabs + search/semester/subject/type filters + Sem badges + sort/export)
    │       ├── <SubjectManager>   // "/admin/subjects" — Full-width 1/2/3-col semester-grouped CRUD subjects, filter chips, Home visibility badges & summary
    │       ├── <AdminCalendar>    // "/admin/calendar" — Dedicated calendar view in admin (Month/Week/Agenda)
    │       ├── <NotesManager>     // "/admin/notes" — Full-width 1/2/3-col subject folders, 2-col xl+ note rows, <optgroup> selector & search
    │       └── <SettingsManager>  // "/admin/settings" — Full-width 2-col xl+ equal-height Active Semester & College Material URL cards with aligned footers
    │
    └── <NotFoundPage> (Lazy)      // "*" — 404
```

### 3.2 State Management

BatchHub uses **local component state + custom hooks** — no global state library.

| Hook | Source | Purpose |
|------|--------|---------|
| `usePosts(filters)` | `hooks/usePosts.js` | Fetches published posts with filters; provides `posts`, `loading`, `error`, `refetch` |
| `useUpcomingDeadlines()` | `hooks/usePosts.js` | Fetches posts with future `due_date`, sorted ascending |
| `useCalendarPosts(year, month, options)` | `hooks/useCalendar.js` | Fetches posts with `due_date` falling within the month for calendar grid views (supports `includeDrafts` and `status` options) |
| `useArchivePosts(filters, sortBy)` | `hooks/useArchivePosts.js` | Fetches archived deliverables (`status='archived'`) with client-side sorting (newest, oldest, due-date, title-az) |
| `useNotes(filters)` | `hooks/useNotes.js` | Fetches study notes from the `notes` table supporting search and subject filtering |
| `useCollegeMaterial()` | `hooks/useCollegeMaterial.js` | Provides active College Study Material Drive URL with module cache & real-time sync |
| `usePost(id)` | `hooks/usePost.js` | Fetches a single post by UUID |
| `useSubjects()` | `hooks/useSubjects.js` | Fetches all subjects sorted by name |
| `useAdmin()` | `hooks/useAdmin.js` | Manages auth state: `isAuthenticated`, `login()`, `logout()` with instant demo bypass |
| `useTheme()` | `context/ThemeContext.jsx` | Manages theme state (`dark`, `light`, `system`), persistence in `localStorage`, and DOM attribute syncing |


### 3.3 API Layer (`lib/api.js`) & Client SWR Cache (`lib/cache.js`)

All data fetching is centralised in a single API module that:
- Checks `isSupabaseConfigured()` before every call
- Falls back to in-memory `DEMO_POSTS` / `DEMO_SUBJECTS` / `DEMO_NOTES` arrays
- Uses `lib/cache.js` in Supabase mode for stale-while-revalidate (SWR) caching, in-flight request deduplication, client-side filtering/lookup (`postById`, cached unfiltered feeds/notes/subjects), and cross-hook domain invalidation/patching on mutations
- Routes admin mutations and privileged reads (`fetchAllPosts`, admin `fetchPost` fallback for drafts, admin `fetchCalendarDeadlines`) through `adminRequest()` → `POST /api/admin` to bypass public read RLS restrictions

### 3.4 Dual-Theme Architecture

BatchHub provides a zero-flicker dual-theme system calibrated to the "Editorial Elevated" design language:
- **Anti-Flash Initialization**: Inline `<script>` in `index.html` inspects `localStorage` (`batchhub_theme`) and `prefers-color-scheme` before DOM rendering, applying `data-theme="light|dark"` and class `light|dark` immediately to `<html>`.
- **CSS Variable Ladder**: Defined in `src/index.css` via `:root[data-theme="dark"]` and `[data-theme="light"]`, ensuring that all Tailwind utility classes (`bg-bg`, `bg-surface-2`, `text-text`, `border-border`, etc.) adapt dynamically.
- **Inverted Semantic Tokens**: High-contrast items (such as selected filter chips and primary action buttons) use `bg-[var(--color-text)] text-[var(--color-bg)]` and `text-[var(--color-accent-text)]`, automatically rendering off-white on dark and deep charcoal on light.
- **Theme Controls**: Accessible `<ThemeToggle />` component with animated Sun/Moon icons in `Header.jsx`, `AdminPage.jsx` header bar, and `AdminLogin.jsx`.

---

## 4. Backend Architecture

### 4.1 Serverless Functions

| Endpoint | File | Auth Method | Purpose |
|----------|------|-------------|---------|
| `POST /api/admin` | `api/admin.js` | Bearer token (timing-safe SHA-256) | All admin CRUD operations with 5-layer rate limiting (in-memory & persistent Supabase IP rate limit) |
| `GET /api/calendar` | `api/calendar.js` | None (Public) | Fetch calendar deliverables with start/end date filters (published + archived) via service role; includes opportunistic auto-archive (`?autoArchive=1`) |
| `POST /api/discord` | `api/discord.js` | Ed25519 signature | Discord interaction webhook |
| `GET /api/cron/auto-archive` | `api/cron/auto-archive.js` | `CRON_SECRET`, `ADMIN_PASSWORD`, or Vercel internal cron header (`x-vercel-cron: 1`) | Daily auto-archive of expired posts (> 24h past due) with fail-closed security |

### 4.2 Admin API Actions

The admin endpoint uses a single `POST` with an `action` field to route requests:

| Action | Payload | Result |
|--------|---------|--------|
| `getAllPosts` | _(none)_ | Select all posts (bypassing public RLS) with joins |
| `getPost` | `{id}` | Select single post by ID (bypassing public RLS) with joins |
| `getCalendarDeadlines` | `{start, end, includeDrafts, status}` | Select published, archived, and draft posts within date range with joins |
| `createPost` | Post fields | Insert + return with joins |
| `updatePost` | `{id, updates}` | Update + return with joins |
| `deletePost` | `{id}` | Delete row |
| `createSubject` | Subject fields | Insert + return |
| `updateSubject` | `{id, updates}` | Update + return |
| `deleteSubject` | `{id}` | Delete row |
| `autoArchiveExpired` | _(none)_ | Archive published posts with `due_date` > 24h past |
| `getSetting` | `{key}` | Select global app setting from `app_settings` |
| `updateSetting` | `{key, value}` | Upsert validated setting into `app_settings` |

### 4.3 Security Layers
 
```
Request arrives at /api/admin
    │
    ├── 1. CORS headers set (Access-Control-Allow-*)
    ├── 2. Method check (POST only)
    ├── 3. Layer 1: In-memory IP rate limiter (10 failed attempts / 24-hour lockout)
    ├── 4. Layer 2: In-memory device fingerprint limiter (10 failed attempts / 24-hour lockout)
    ├── 5. Layer 3: Cloudflare Turnstile token verification on login (__ping)
    ├── 6. Layer 4: Timing-safe SHA-256 password comparison (crypto.timingSafeEqual against ADMIN_PASSWORD)
    ├── 7. Layer 5: Combined persistent IP + global rate limit check via Supabase (skipped for 60s on warm verified CRUD sessions; always checked on __ping, cold starts, and invalid auth)
    ├── 8. Log attempt to Supabase (admin_login_attempts table) on __ping login or failed auth
    ├── 9. Clear IP and fingerprint failures on success + background cleanup of old logs (>7 days) on __ping
    ├── 10. Reuse module-level Supabase client (SERVICE_ROLE_KEY)
    ├── 11. Payload sanitised via pick() with field whitelists
    └── 12. Action routed and executed (or returns { data: { authenticated: true } } on __ping)
```

---

## 5. Database Architecture

### 5.1 Entity Relationship

```
subjects (1) ──────────< (N) posts
    │                         │
    │ id (PK, UUID)           │ id (PK, UUID)
    │ name                    │ title
    │ code                    │ content
    │ color                   │ type
    │ created_at              │ subject_id (FK)
                              │ is_pinned
                              │ pinned_until
                              │ status
                              │ due_date
                              │ tags[]
                              │ links (JSONB: [{label, url}])
                              │ created_by
                              │ created_at
                              │ updated_at (trigger)
                              │
    └──────────────────< (N) notes
                              │ id (PK, UUID)
                              │ title
                              │ subtitle
                              │ url
                              │ tags
                              │ subject_id (FK)
                              │ created_at
                              │ updated_at (trigger)

app_settings (standalone key-value store)
    │ key (PK, TEXT)
    │ value (TEXT)
    │ updated_at (TIMESTAMPTZ)

admin_login_attempts (standalone log table)
    │ id (PK, UUID)
    │ ip (TEXT)

    │ fingerprint (TEXT)
    │ success (BOOLEAN)
    │ attempted_at (TIMESTAMPTZ)
```

### 5.2 Indexes

| Index | Column(s) | Type | Purpose |
|-------|-----------|------|---------|
| `idx_posts_type` | `type` | B-tree | Filter by content type |
| `idx_posts_status` | `status` | B-tree | Filter published/draft/archived |
| `idx_posts_subject` | `subject_id` | B-tree | Filter by subject |
| `idx_posts_due_date` | `due_date` | B-tree | Deadline queries |
| `idx_posts_status_due_date` | `(status, due_date)` | B-tree | Combined status + deadline range queries |
| `idx_posts_created_at` | `created_at DESC` | B-tree | Chronological ordering |
| `idx_posts_is_pinned` | `is_pinned` (partial) | B-tree | Only pinned posts |
| `idx_attachments_post` | `post_id` | B-tree | Join performance |
| `idx_posts_search` | `title + content` | GIN (tsvector) | Full-text search |
| `idx_login_attempts_attempted_at` | `attempted_at DESC` | B-tree | Fast 24-hour rate-limit window checks |
| `idx_login_attempts_success` | `success` (partial) | B-tree | Quick count of failed attempts |
| `idx_login_attempts_success_time` | `(success, attempted_at DESC)` (partial) | B-tree | Combined 24h global failure lookup |
| `idx_login_attempts_ip_success_time` | `(ip, success, attempted_at DESC)` (partial) | B-tree | Combined per-IP 24h failure lookup |
| `idx_login_attempts_fingerprint` | `fingerprint` (partial) | B-tree | Fast device lookup |

### 5.3 Row Level Security Policies

| Table | Operation | Policy |
|-------|-----------|--------|
| `subjects` | SELECT | Public (all) |
| `posts` | SELECT | Public WHERE `status = 'published'` |
| `attachments` | SELECT | Public (all) |
| `admin_login_attempts` | ALL | Service role only (no public access) |
| All tables | ALL | Service role only (admin/bot operations) |

---

## 6. Deployment Architecture

```
GitHub Repository
    │
    ▼ (push / PR merge)
Vercel CI/CD
    │
    ├── Build: vite build → dist/
    ├── Deploy static assets to CDN
    ├── Deploy api/ functions as serverless
    └── Apply vercel.json:
        • SPA rewrite: /* → /index.html (except /api/*)
        • Security headers: CSP (including Turnstile), X-Frame-Options, X-Content-Type-Options, Referrer-Policy
```

### Environment Variables (Vercel Dashboard)

| Variable | Exposure | Description |
|----------|----------|-------------|
| `VITE_SUPABASE_URL` | Build time (bundled into client) | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Build time (bundled into client) | Supabase anon key |
| `VITE_TURNSTILE_SITE_KEY` | Build time (bundled into client) | Cloudflare Turnstile public site key |
| `ADMIN_PASSWORD` | Runtime only (serverless functions) | Admin dashboard master password |
| `SUPABASE_SERVICE_ROLE_KEY` | Runtime only (serverless functions) | Full database access key |
| `TURNSTILE_SECRET_KEY` | Runtime only (serverless functions) | Cloudflare Turnstile server validation key |
| `DISCORD_PUBLIC_KEY` | Runtime only (serverless functions) | Discord interaction webhook signature verification |




