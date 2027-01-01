# BatchHub — AI Agent Guidelines

> **Version:** 2.2  
> **Last Updated:** 2027-01-01

This file provides context and rules for AI coding agents working on the BatchHub codebase.

---

## 1. Project Context

**BatchHub** is a centralized academic information gallery for college batches. It replaces scattered WhatsApp messages with one organized, searchable web app.

- **Frontend:** React 19 SPA with Vite 6, Tailwind CSS v4, React Router v7 (with route code splitting)
- **Backend:** Supabase (PostgreSQL) with Vercel Serverless Functions
- **Design:** Editorial Elevated dual-theme aesthetic (Dark mode baseline `#000000` to `#141414` with `#f5f5f4` text; Light mode paper aesthetic `#F8F7F4` to `#FFFFFF` with `#181716` deep charcoal text), Playfair Display headings, Inter body, warm amber accents (`#D4A574` in dark, `#A86A24` in light) for focal hierarchy and urgency, square corners (0px border-radius)

---

## 2. File Structure & Conventions

```
src/
├── main.jsx              # Entry point — ThemeProvider, BrowserRouter, theme-aware Toaster
├── App.jsx               # Route definitions with lazy loading & Suspense
├── index.css             # Design system — @theme tokens, dark/light definitions, animations, utilities
├── context/
│   └── ThemeContext.jsx  # ThemeProvider + useTheme() — persistent dark/light/system theme state
├── lib/
│   ├── supabase.js       # Supabase client init (returns null if not configured)
│   ├── cache.js          # Client SWR cache, in-flight request deduplication & mutation sync
│   ├── api.js            # ALL data fetching — dual-mode (Supabase + demo fallback) with caching
│   ├── constants.js      # Content types, statuses, app metadata, sort options, default material URL
│   ├── demoData.js       # In-memory mock data & settings for demo mode
│   ├── notifications.js  # Browser Notification, SW push & deadline reminder helpers
│   ├── semesters.js      # Shared pure semester helpers (grouping, visibility, impact preview)
│   └── fingerprint.js    # Client device fingerprinting (hardware & canvas hashing)
├── hooks/
│   ├── usePosts.js       # usePosts(filters), useUpcomingDeadlines()
│   ├── usePost.js        # usePost(id)
│   ├── useSubjects.js    # useSubjects()
│   ├── useNotes.js       # useNotes({ search, subjectId }) — notes gallery query
│   ├── useCalendar.js    # useCalendarPosts(year, month)
│   ├── useArchivePosts.js# useArchivePosts(filters, sortBy) — archived post query & multi-sort
│   ├── useCollegeMaterial.js# useCollegeMaterial() — reactive college study material URL state & sync
│   ├── useActiveSemester.js # useActiveSemester() — reactive active semester filter state & sync
│   ├── useNotifications.js# useNotifications() — push subscription, new-post & deadline alerts
│   └── useAdmin.js       # useAdmin() — auth state + login/logout + 24h lockout (instant demo bypass)
├── components/
│   ├── layout/           # Header, Footer
│   ├── ui/               # Badge, SearchBar, FilterBar, ArchiveSortBar, ThemeToggle, NotificationToggle, Modal, LoadingState, ErrorState, EmptyState
│   ├── posts/            # PostCard, PostGrid, DeadlineBanner, PinnedSection, NoticesSection
│   ├── notes/            # FolderCard, NoteCard — folder cards & gallery cards for externally-hosted study notes
│   ├── calendar/         # CalendarGrid, CalendarWeekView, CalendarAgendaView, CalendarSidebar, CalendarControls
│   └── admin/            # AdminLogin (with back-to-home escape hatch), AdminSidebar, SubjectSelectOptions, PostForm, PostTable, SubjectManager, NotesManager (subject folders & notes CRUD), AdminCalendar, SettingsManager
└── pages/
    ├── HomePage.jsx      # Student feed with structured sections
    ├── CalendarPage.jsx  # Full-page deadlines calendar (Month, Week, Agenda) with sidebar inspector
    ├── ArchivePage.jsx   # Full-page past & archived events browser with search, filters & sorting
    ├── NotesPage.jsx     # Study notes gallery — links to externally-hosted HTML notes
    ├── PostPage.jsx      # Full post detail view
    ├── AdminPage.jsx     # Admin dashboard with nested routes & live student preview
    └── NotFoundPage.jsx  # 404 page

api/
├── admin.js              # Secure admin API (auth + 4-tier rate limit/Turnstile + CRUD)
├── calendar.js           # Public serverless calendar deadlines API (service-role query for published + archived)
├── notifications.js      # Public serverless Web Push subscription API (VAPID config + subscribe/update/unsubscribe)
├── discord.js            # Discord interaction webhook
└── cron/
    └── auto-archive.js   # Vercel Cron — daily auto-archive of expired posts (Hobby tier compliant)

supabase/
├── schema.sql            # Database DDL + indexes + RLS policies + triggers + admin_login_attempts
└── seed.sql              # Sample data for initial setup

scripts/
└── register-discord-commands.js   # One-time Discord slash command registration

public/
└── theme-init.js         # External pre-hydration theme initializer (CSP-compliant, zero FOUC)
```

---

## 3. Coding Conventions

### 3.1 General

- **Language:** JavaScript (ES Modules, `"type": "module"`)
- **No TypeScript** — the project uses plain JSX
- **Functional components only** — no class components
- **Custom hooks** for all data fetching logic
- **No global state library** — local `useState` + hook composition

### 3.2 Naming

| Element | Convention | Example |
|---------|-----------|---------|
| Components | PascalCase | `PostCard.jsx`, `DeadlineBanner.jsx` |
| Hooks | camelCase with `use` prefix | `usePosts.js`, `useAdmin.js` |
| API functions | camelCase verbs | `fetchPosts()`, `createPost()`, `deleteAttachment()` |
| CSS variables | kebab-case with prefix | `--color-text-muted`, `--text-sm` |
| Constants | SCREAMING_SNAKE_CASE | `CONTENT_TYPES`, `MAX_FILE_SIZE` |
| Files | PascalCase for components, camelCase for utilities | `PostForm.jsx`, `api.js` |

### 3.3 Styling

- **Tailwind CSS v4** with `@theme` block in `index.css` for design tokens
- Use CSS variables from the design system (`var(--color-*)`, `var(--text-*)`)
- Surface elevation ladder: `--color-bg` (`#000000`), `--color-surface` (`#000000`), `--color-surface-2` (`#0c0c0c`), `--color-surface-3` (`#141414`), `--color-surface-hover` (`#171717`)
- Warm amber accent tokens: `--color-amber` (`#D4A574`), `--color-amber-dim`, `--color-amber-glow` for subtle focal points and urgent deliverable highlights
- Custom utility classes defined in `index.css`: `.glass`, `.glass-strong`, `.skeleton`, `.prose`, `.input-field`, `.line-clamp-*`, `.scrollbar-hide`, `.section-divider`, `.grain-overlay`, `.scroll-reveal`
- CSS animations: `animate-fade-in`, `stagger-children`, `animate-count-pulse`, `animate-diamond-pulse`, `scroll-reveal`
- Prefer inline Tailwind classes over creating new CSS classes
- Border-radius tokens are all `0px` (sharp/square aesthetic) — **do not add rounded corners**

### 3.4 Component Patterns

- Components receive data via props; hooks handle fetching
- Loading/error/empty states are handled by dedicated UI components
- Admin mutations go through `adminRequest()` which calls `/api/admin`
- Toast notifications via `react-hot-toast` for all user-facing feedback
- Animations use CSS (`animate-fade-in`, `stagger-children`, `count-pulse`, `diamond-pulse`) — no JS animation libraries

---

## 4. Data Flow Rules

### 4.1 Always Dual-Mode

Every function in `lib/api.js` MUST check `isSupabaseConfigured()` first:
- If **false** → operate on `DEMO_POSTS` / `DEMO_SUBJECTS` / `DEMO_NOTES` arrays in memory
- If **true** → use the Supabase client

### 4.2 Admin Operations

All write operations (create, update, delete) and privileged queries (`fetchAllPosts`, `fetchPost` for non-published posts) MUST go through the serverless function at `/api/admin`:
- Client sends `{ action, payload }` as POST body
- Server validates auth via Bearer token
- Server sanitises payload via `pick(payload, ALLOWED_FIELDS)`
- Server uses Supabase Service Role key (bypasses RLS)

**Never** write directly to Supabase from the client, and do not rely on client `anon` key queries for admin views of drafts or archived posts. The anon key has read-only access strictly limited to `status = 'published'` via RLS.

### 4.3 Resource Links & Documents

BatchHub unifies attachments and resource references into standard `{ label, url }` pairs stored in the `links` JSONB field on posts. This allows attaching Google Drive folders, Classroom links, GitHub repos, or direct PDF links cleanly without object storage egress or upload size bottlenecks. Links are order-preserved and can be rearranged in the admin editor via drag handles or Move Up / Move Down controls.

---

## 5. Security Rules (Do NOT Violate)

| Rule | Detail |
|------|--------|
| **No client-side password checking** | The admin password is never compared in the browser |
| **No VITE_ prefix for secrets** | `ADMIN_PASSWORD`, `SUPABASE_SERVICE_ROLE_KEY`, `TURNSTILE_SECRET_KEY`, `DISCORD_PUBLIC_KEY`, `CRON_SECRET` must NOT have `VITE_` prefix |
| **VITE_ prefix for client keys** | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_TURNSTILE_SITE_KEY` require `VITE_` prefix |
| **5-Layer Admin Protection** | IP rate limit (10/24h in-memory + persistent Supabase check), Device fingerprint limit (10/24h), Cloudflare Turnstile bot verification, and Global Supabase limit (30/24h) |
| **SHA-256 Timing-Safe Compares** | String comparisons in admin and cron handlers use `crypto.createHash('sha256')` + `crypto.timingSafeEqual` |
| **Payload & URL Whitelisting** | Always use `pick()` for DB fields and validate link protocols against `https?://` and `mailto:` |
| **Sanitise user input** | Escape search queries for PostgREST wildcards; disallow dangerous Markdown elements and URI schemes |
| **Never expose service role key** | It goes only in Vercel env vars (runtime), never in client bundle |

---

## 6. Database Rules

- All tables have **RLS enabled** — never disable it
- The `updated_at` column is auto-managed by a PostgreSQL trigger — do not set it manually
- `posts.type` is constrained to: `assignment`, `lab`, `notice`, `deadline`, `resource`, `important`
- `posts.status` is constrained to: `published`, `draft`, `archived`
- `attachments` cascade-delete when their parent post is deleted
- `subject_id` is set to NULL when a subject is deleted (`ON DELETE SET NULL`)
- `notes` table stores admin-managed study notes with external URLs; `subject_id` FK to `subjects` (`ON DELETE SET NULL`)

---

## 7. Adding New Features — Checklist

When adding a new feature, follow this checklist:

1. **Database changes** → Update `supabase/schema.sql` (add columns, indexes, policies)
2. **API layer** → Add functions in `lib/api.js` with dual-mode (Supabase + demo)
3. **Server actions** → Add new action cases in `api/admin.js` with field whitelists
4. **Hooks** → Create or extend hooks in `hooks/` for data fetching
5. **Components** → Build in the appropriate `components/` subdirectory
6. **Pages** → Wire into routes in `App.jsx`
7. **Constants** → Add any new enums/config to `lib/constants.js`
8. **Demo data** → Update `lib/demoData.js` to include sample data for the new feature
9. **Design tokens** → Add CSS variables to `index.css` `@theme` block if new colours/sizes are needed
10. **Responsive optimization** → Optimize and verify every new feature/UI change across **laptop/desktop**, **tablet**, and **mobile** viewports (proper spacing, wrapping, touch targets ≥40px, no horizontal overflow)
11. **Documentation & Version Control** → Update system markdown files (`AGENTS.md`, `TASKS.md`, `ARCHITECTURE.md`, `PRD.md`, `REQUIREMENTS.md`, `TECH_STACK.md`, `README.md`) & push the code to GitHub

---

## 8. Common Pitfalls

| Pitfall | Correct Approach |
|---------|-----------------|
| Forgetting demo mode fallback | Always add `if (!isSupabaseConfigured())` branch |
| Skipping responsive optimization | Always optimize new features and UI changes for laptop/desktop, tablet, and mobile viewports |
| Adding rounded corners | All `--radius-*` tokens are `0px` — this is intentional |
| Using colourful type badges | The design is monochromatic — types use `var(--color-text)` variants |
| Overusing warm amber accent | Use `--color-amber` sparingly (focal highlights, urgency, thin rules, subtle hover glow) to preserve monochromatic editorial baseline |
| Direct Supabase writes from client | Route all mutations through `/api/admin` |
| Hardcoding the app name | Use `APP_NAME` and `APP_TAGLINE` from `constants.js` |
| Using `useEffect` for data fetching without cleanup | Follow the patterns in existing hooks |
| Adding new npm dependencies without justification | Keep the bundle lean; prefer built-in/existing solutions |
| Forgetting to sync docs & GitHub | Always update system markdown files & push the code to GitHub |

---

## 9. Workflow & Repository Synchronization

- **Update System Markdown Files**: Whenever any features, fixes, architecture adjustments, or configuration changes are made, keep all corresponding system markdown files up-to-date (`AGENTS.md`, `TASKS.md`, `ARCHITECTURE.md`, `PRD.md`, `REQUIREMENTS.md`, `TECH_STACK.md`, `README.md`).
- **Push Code to GitHub**: Upon completing and verifying implementation and documentation updates, stage, commit, and push the code directly to GitHub.

