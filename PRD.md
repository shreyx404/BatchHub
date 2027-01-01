# BatchHub — Product Requirements Document (PRD)

> **Version:** 2.0  
> **Last Updated:** 2027-01-01  
> **Status:** Living Document

---

## 1. Vision & Problem Statement

### The Problem

College batches rely on WhatsApp groups to share assignments, deadlines, lab schedules, and notices. This creates:

- **Information overload** — important updates get buried under casual conversation.
- **No searchability** — students scroll endlessly to find a specific assignment or deadline.
- **No structure** — everything is dumped into one flat chat with no categorisation.
- **No accountability** — no single source of truth; conflicting information spreads easily.
- **Ephemeral media** — attachments expire, links rot, and context is lost.

### The Vision

**BatchHub** is *one organised place for everything your batch needs to know* — a modern, mobile-first web app that replaces scattered WhatsApp messages with a centralized, searchable, and structured academic information gallery.

---

## 2. Target Users & Personas

| Persona | Role | Goals |
|---------|------|-------|
| **Student** | Passive consumer | Browse updates, check deadlines, access resource links/documents, share links with classmates |
| **Batch Representative (BR)** | Admin / Content creator | Post assignments, notices, deadlines; manage subjects; keep information current |
| **Discord-active BR** | Power user | Post updates directly from Discord without opening the web app |

---

## 3. Core Features

### 3.1 Student-Facing (Public)

| # | Feature | Description |
|---|---------|-------------|
| F-01 | **Structured Feed** | Notices → Pinned → Deadline-sorted → General updates |
| F-02 | **Deadline Banner** | Horizontal scrollable banner showing upcoming deadlines with countdown timers; urgent items (< 48h) are visually highlighted |
| F-03 | **Dynamic Unpinning** | Posts with expired `pinned_until` duration or expired `due_date` automatically lose their pinned status client-side |
| F-04 | **Search** | Debounced (150 ms) full-text search across title and content fields with `Ctrl + K` shortcut |
| F-05 | **Filters** | Filter by content type (assignment, lab, notice, etc.) and by subject |
| F-06 | **Post Detail Page** | Full Markdown rendering, tags (if legacy), direct resource links & attachments in defined order, and formatted share button |
| F-07 | **Deep Links & Sharing** | Every post has a unique URL (`/post/:id`) shareable via native Web Share API with rich formatted text (`*<Title>*\n\n_BatchHub :_ ->\n<Link>`) and robust clipboard fallback |
| F-08 | **Academic Deadlines Calendar View** | Full-page interactive calendar (`/calendar`) supporting **Month**, **Week** (7-day timetable with touch scrolling), and **Agenda** (chronological grouped timeline strictly presenting upcoming deliverables with countdowns, contained independent scroll, and sticky date headers) views, complete with default selection date set to TODAY, subject filter chips, date navigation, today snap-back, urgency indicators (< 24h red badges), selected-date inspector drawer with direct resource links, upcoming 7-day queue, and faded-out display of past & archived events in grid/week views |
| F-08a | **Demo Mode** | App runs with sample data when Supabase is not configured, allowing UI preview without a database |
| F-08b | **Mobile & Tablet Optimization** | End-to-end responsive design with safe area insets (`viewport-fit=cover`), touch-action manipulation, inertia scrolling, touch targets (≥40–44px), mobile-stacked link editors, sticky bottom submit action bar, bottom-sheet modals, and fluid typography |
| F-08c | **Contained Agenda Scroll & Default Today Selection** | Isolated viewport-bounded scroll container for Agenda views with sticky date group headers and default selection to TODAY for instant deliverable inspection across both Student and Admin calendars |
| F-08d | **Past Events & Deliverables Archive** | Dedicated full-page archive section (`/archive`) accessible via header navigation for browsing, searching (`Ctrl + K`), filtering (by content type and subject), and sorting (Recent, Oldest, Due Date, A → Z) past events, expired deadlines, and completed assignments. Synchronizes search, filter, and sort state with URL query parameters for direct sharing and back/forward navigation. |
| F-08e | **Editorial Elevated Design System** | Dark editorial aesthetic upgraded with 5-tier surface elevation ladder (`#000000` to `#141414`), warm amber accent tokens (`#D4A574`) for subtle focal hierarchy and urgency, compact Home intro strip (tagline + live batch stats counter with branding kept in the sticky header), typographic countdown cards (`DD:HH:MM`) with live ticking, Bento grid layouts in notices & pinned feeds, continuous ledger timeline (`gap-0`), section dividers with diamond markers, and historical styling for the archive page. |
| F-08f | **Dark / Light Theme Toggle** | Dual-theme system featuring the baseline dark editorial aesthetic alongside a light editorial paper aesthetic (`#F8F7F4` linen background, `#FFFFFF` cards, `#181716` deep charcoal typography, `#A86A24` calibrated amber ink). Zero-flicker anti-flash startup script in `index.html`, `localStorage` persistence under `batchhub_theme`, dynamic OS preference listener, and sharp `<ThemeToggle />` controls with Sun/Moon animations in header navigation, admin dashboard, and login screen. |
| F-08g | **College Study Material Header Button** | Permanent header navigation button located between **Archive** and the **Theme toggle**, redirecting students directly to the batch's centralized Google Drive repository for semester materials, notes, syllabus, and study resources in a new tab (`target="_blank" rel="noopener noreferrer"`). |
| F-08h | **Notes Gallery (Folder View)** | Dedicated full-page Notes section (`/notes`) replacing flat lists with an intuitive folder-based UI. Subjects act as folders containing externally-hosted HTML study notes with note counts and semester badges. Features semester filtering and global debounced search spanning across all subjects. |
| F-08i | **Multi-Semester Organization** | Non-destructive semester tagging (`subjects.semester`) paired with an admin-controlled **Active Semester** (`app_settings.active_semester`). Home and Calendar focus on the current semester while Archive and Notes provide `All Semesters / Sem X` filter strips so prior semesters remain permanently browsable. |

### 3.2 Admin Dashboard (Password-Protected)

| # | Feature | Description |
|---|---------|-------------|
| F-09 | **Secure Login & Multi-Layer Defense** | Password validated server-side with SHA-256 hashed `crypto.timingSafeEqual`; protected by 4 security layers: 10 attempts / 24-hour lockout per IP, per-device fingerprint tracking, Cloudflare Turnstile bot verification, and a 30 failed attempts / 24-hour global site-wide limit |
| F-09a | **Back to Home Navigation** | Dedicated top-left return navigation link ("← Back to BatchHub") on the admin login screen allowing students or users who navigate to `/admin` to smoothly return to the public homepage |
| F-10 | **Dashboard Overview & Live Student View** | Active-semester context chip, stats cards (total posts, published, drafts, archived, subjects with Home-visible count), quick actions, and embedded "Student View" preview with hidden-filter warning when the active semester has 0 subjects |
| F-11 | **Post CRUD & Management** | Full-width 2-column `xl+` post editor (`Edit / Split / Preview` Markdown + resource links on left; sticky Details, Status, Schedule, Pin Duration, and desktop actions on right; sticky bottom bar on `< xl`), semester-grouped subject `<optgroup>` selector with non-active semester warning, status tabs, search + semester + subject + type filters, `Sem X` row badges, and created/due date sorting |
| F-12 | **Subject Manager** | Full-width responsive `1 / 2 / 3`-column grid to create, edit, and delete subjects with color coding, semester assignment (`Sem 1`–`Sem 8`, defaulting to active semester), semester filter chips & grouping, `On Home` / `Hidden on Home` badges, Home-visibility summary, and live post/note counts |
| F-13 | **Resource Links & Attachments** | Add and rearrange labeled resource links (Google Drive, Classroom, PDFs, GitHub) using drag-and-drop handles or 1-click Move Up / Move Down buttons |
| F-14 | **Metadata & Pin Duration Management** | Pin duration presets (`Indefinite`, `Until Due Date`, `24 Hours`, `3 Days`, `1 Week`, `2 Weeks`, `Custom Date`) with live expiration preview, external links (label + URL pairs with sequence reordering), due dates, and status control (tag input omitted for streamlined publishing) |
| F-14a | **Admin Calendar View** | Dedicated multi-mode calendar view in Admin Dashboard (`/admin/calendar`) with a 3-tier full-width header (title + `+ New Deadline`, date nav + `TODAY` | `MONTH / WEEK / AGENDA` + `SEARCH`, bordered filter strip with status chips and semester-grouped `Subject` `<select>`), upcoming queue, and direct "Edit Post" shortcuts (with past/archived items excluded in Agenda mode) |
| F-14b | **App Settings & Material Link Manager** | Full-width 2-column `xl+` admin settings view (`/admin/settings`) accessible from sidebar and dashboard quick actions with equal-height aligned cards to manage the global **Active Semester** (with live student-visibility impact preview, 0-subject warnings, and review links) and College Study Material URL with live validation, test links, reset to defaults, and instant real-time cross-component sync. |
| F-14c | **Admin Notes Manager (Subject Folders)** | Full-width responsive `1 / 2 / 3`-column subject folder interface (`/admin/notes`) mirroring the student gallery with single-row search + semester toolbar (defaulting to active semester when populated), `Sem X` metadata badges, subject-colored ledger diamonds, `2`-column `xl+` note rows, semester-grouped subject `<optgroup>` selector, live note counts, contextual creation, URL validation, and cross-subject search. |


### 3.3 Discord Bot Integration (Optional)

| # | Feature | Description |
|---|---------|-------------|
| F-15 | **Full Post Management via `/post`** | Comprehensive slash subcommands: `/post create` (with subject autocomplete, links parsing), `/post update`, `/post delete`, `/post pin`, `/post unpin`, `/post list`, `/post view` (rich embed), `/post archive`, and `/post publish` |
| F-16 | **Signature Verification** | Cryptographic Ed25519 signature verification using `tweetnacl` to validate all incoming Discord interactions |
| F-17 | **Subject Autocomplete** | Live subject search on Discord `type: 4` interactions |

---

## 4. Content Model

### 4.1 Content Types

| Type | Use Case |
|------|----------|
| `assignment` | Homework and assignments |
| `lab` | Lab work and practicals |
| `notice` | General announcements |
| `deadline` | Important date reminders |
| `resource` | Study materials and references |
| `important` | Urgent, high-priority updates |

### 4.2 Post Statuses

| Status | Visibility |
|--------|------------|
| `published` | Visible to all students in main feed & calendar |
| `draft` | Only visible in admin dashboard |
| `archived` | Hidden from public home feed; visible in Admin Posts table and in Calendar views (in faded-out theme) |

---

## 5. Feed Ordering Logic

When no filters are active, the homepage displays posts in this priority order:

1. **Notices & Important** — highlighted section at the top
2. **Pinned posts** — excluding any already shown in notices
3. **Posts with due dates** — sorted ascending by deadline (soonest first)
4. **Posts without due dates** — sorted ascending by `created_at` (FCFS)

When filters or search are active, all sections collapse into a flat, chronological list.

---

## 6. Non-Functional Requirements

| Requirement | Target |
|-------------|--------|
| **Performance** | First Contentful Paint < 1.5s on 4G |
| **Mobile-first** | Fully usable on 320px+ screens |
| **Accessibility** | Focus-visible outlines, semantic HTML, ARIA labels on interactive elements |
| **Security** | RLS on all tables, timing-safe password comparison, 4-tier brute force defense: 10 attempts / 24h lockout per IP & device fingerprint, Cloudflare Turnstile anti-bot, 30/day global rate limiting, CSP headers, payload field whitelisting |
| **Offline resilience** | Demo mode with sample data when DB is unavailable |
| **SEO** | Proper meta tags, semantic heading hierarchy |

---

## 7. Success Metrics

| Metric | Target |
|--------|--------|
| Adoption | > 80% of batch members use BatchHub as primary source within 2 weeks |
| Engagement | Average 3+ visits per week per student |
| Admin efficiency | BR can create and publish a post in < 60 seconds |
| Data freshness | Zero stale pinned posts (dynamic unpinning handles this automatically) |

---

## 8. Out of Scope (v1)

- User authentication for students (currently public read-only)
- Push notifications (supported) — email alerts out of scope
- Comments or reactions on posts
- Multi-batch / multi-tenant support (deploy a separate instance per batch if needed)
- Analytics dashboard for admin
- PWA / offline caching



