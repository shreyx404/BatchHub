-- ============================================================
-- BatchHub — Database Schema
-- Run this in Supabase SQL Editor to set up the database
-- ============================================================

-- Enable UUID extension (usually already enabled)
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- SUBJECTS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS subjects (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT NOT NULL,
  code       TEXT,
  color      TEXT DEFAULT '#6366f1',
  semester   INTEGER CHECK (semester IS NULL OR (semester >= 1 AND semester <= 12)),
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- POSTS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS posts (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title       TEXT NOT NULL,
  content     TEXT,
  type        TEXT NOT NULL CHECK (type IN ('assignment', 'lab', 'notice', 'deadline', 'resource', 'important')),
  subject_id  UUID REFERENCES subjects(id) ON DELETE SET NULL,
  is_pinned   BOOLEAN DEFAULT false,
  pinned_until TIMESTAMPTZ,
  status      TEXT DEFAULT 'published' CHECK (status IN ('published', 'draft', 'archived')),
  publish_at  TIMESTAMPTZ,
  due_date    TIMESTAMPTZ,
  tags        TEXT[] DEFAULT '{}',
  links       JSONB DEFAULT '[]',
  created_by  TEXT DEFAULT 'admin',
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- ATTACHMENTS TABLE
-- ============================================================
CREATE TABLE IF NOT EXISTS attachments (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id    UUID NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  file_name  TEXT NOT NULL,
  file_url   TEXT NOT NULL,
  file_size  BIGINT,
  file_type  TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- ============================================================
-- INDEXES
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_posts_type ON posts(type);
CREATE INDEX IF NOT EXISTS idx_posts_status ON posts(status);
CREATE INDEX IF NOT EXISTS idx_posts_subject ON posts(subject_id);
CREATE INDEX IF NOT EXISTS idx_posts_due_date ON posts(due_date);
CREATE INDEX IF NOT EXISTS idx_posts_publish_at ON posts(publish_at) WHERE publish_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_posts_status_due_date ON posts(status, due_date);
CREATE INDEX IF NOT EXISTS idx_posts_created_at ON posts(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_posts_is_pinned ON posts(is_pinned) WHERE is_pinned = true;
CREATE INDEX IF NOT EXISTS idx_attachments_post ON attachments(post_id);

-- Full-text search index on title and content
CREATE INDEX IF NOT EXISTS idx_posts_search ON posts USING gin(
  to_tsvector('english', coalesce(title, '') || ' ' || coalesce(content, ''))
);

-- ============================================================
-- AUTO-UPDATE updated_at TRIGGER
-- ============================================================
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_posts_updated_at ON posts;
CREATE TRIGGER trigger_posts_updated_at
  BEFORE UPDATE ON posts
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

-- Enable RLS on all tables
ALTER TABLE subjects ENABLE ROW LEVEL SECURITY;
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE attachments ENABLE ROW LEVEL SECURITY;

-- Public read access (anon can SELECT)
CREATE POLICY "Public read subjects"  ON subjects  FOR SELECT USING (true);
CREATE POLICY "Public read posts"     ON posts     FOR SELECT USING (status IN ('published', 'archived'));
CREATE POLICY "Public read attachments" ON attachments FOR SELECT USING (true);

-- Service role has full access (used by Edge Functions)
CREATE POLICY "Service role full access subjects" ON subjects
  FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access posts" ON posts
  FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access attachments" ON attachments
  FOR ALL USING (auth.role() = 'service_role');

-- ============================================================
-- ADMIN LOGIN ATTEMPTS TABLE (Global Rate Limiting)
-- Tracks all login attempts for persistent, cross-IP rate limiting
-- ============================================================
CREATE TABLE IF NOT EXISTS admin_login_attempts (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ip          TEXT NOT NULL DEFAULT 'unknown',
  fingerprint TEXT,
  success     BOOLEAN NOT NULL DEFAULT false,
  attempted_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes for efficient rate limit queries
CREATE INDEX IF NOT EXISTS idx_login_attempts_attempted_at ON admin_login_attempts(attempted_at DESC);
CREATE INDEX IF NOT EXISTS idx_login_attempts_success ON admin_login_attempts(success) WHERE success = false;
CREATE INDEX IF NOT EXISTS idx_login_attempts_success_time ON admin_login_attempts(success, attempted_at DESC) WHERE success = false;
CREATE INDEX IF NOT EXISTS idx_login_attempts_ip_success_time ON admin_login_attempts(ip, success, attempted_at DESC) WHERE success = false;
CREATE INDEX IF NOT EXISTS idx_login_attempts_fingerprint ON admin_login_attempts(fingerprint) WHERE fingerprint IS NOT NULL;

-- RLS: No public access — only service role can read/write
ALTER TABLE admin_login_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Service role full access login_attempts" ON admin_login_attempts
  FOR ALL USING (auth.role() = 'service_role');

-- ============================================================
-- APP SETTINGS TABLE (Key-Value Config)
-- Stores customizable global links and configurations
-- ============================================================
CREATE TABLE IF NOT EXISTS app_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- RLS: Public read (anon can SELECT), Service role full access
ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read app_settings"  ON app_settings  FOR SELECT USING (true);
CREATE POLICY "Service role full access app_settings" ON app_settings FOR ALL USING (auth.role() = 'service_role');

-- ============================================================
-- NOTES TABLE (Admin-managed study notes with external URLs)
-- ============================================================
CREATE TABLE IF NOT EXISTS notes (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title      TEXT NOT NULL,
  subtitle   TEXT,
  subject_id UUID REFERENCES subjects(id) ON DELETE SET NULL,
  url        TEXT NOT NULL,
  tags       TEXT[] DEFAULT '{}',
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notes_subject ON notes(subject_id);
CREATE INDEX IF NOT EXISTS idx_notes_sort ON notes(sort_order);

-- Auto-update updated_at
DROP TRIGGER IF EXISTS trigger_notes_updated_at ON notes;
CREATE TRIGGER trigger_notes_updated_at
  BEFORE UPDATE ON notes FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

-- RLS
ALTER TABLE notes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public read notes" ON notes FOR SELECT USING (true);
CREATE POLICY "Service role full access notes" ON notes
  FOR ALL USING (auth.role() = 'service_role');

-- ============================================================
-- PUSH SUBSCRIPTIONS TABLE (Web Push Notifications)
-- Stores browser push endpoints and student notification preferences
-- ============================================================
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint              TEXT NOT NULL UNIQUE,
  p256dh                TEXT NOT NULL,
  auth                  TEXT NOT NULL,
  notify_new_posts      BOOLEAN DEFAULT true,
  notify_deadlines      BOOLEAN DEFAULT true,
  deadline_hours_before INTEGER DEFAULT 24 CHECK (deadline_hours_before IN (6, 12, 24, 48)),
  created_at            TIMESTAMPTZ DEFAULT now(),
  updated_at            TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_subs_new_posts ON push_subscriptions(notify_new_posts) WHERE notify_new_posts = true;
CREATE INDEX IF NOT EXISTS idx_push_subs_deadlines ON push_subscriptions(notify_deadlines) WHERE notify_deadlines = true;

DROP TRIGGER IF EXISTS trigger_push_subscriptions_updated_at ON push_subscriptions;
CREATE TRIGGER trigger_push_subscriptions_updated_at
  BEFORE UPDATE ON push_subscriptions FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();

-- RLS: No public access — only service role can read/write subscriptions
ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Service role full access push_subscriptions" ON push_subscriptions
  FOR ALL USING (auth.role() = 'service_role');

-- ============================================================
-- REALTIME PUBLICATION (Optional — enables live feed updates)
-- Uncomment and run in Supabase SQL Editor if not already enabled
-- ============================================================
-- ALTER PUBLICATION supabase_realtime ADD TABLE posts;
-- ALTER PUBLICATION supabase_realtime ADD TABLE subjects;
-- ALTER PUBLICATION supabase_realtime ADD TABLE notes;
-- ALTER PUBLICATION supabase_realtime ADD TABLE app_settings;

-- ============================================================
-- MIGRATION: Multi-Semester Support (Run on existing DBs)
-- ============================================================
-- ALTER TABLE subjects
--   ADD COLUMN IF NOT EXISTS semester INTEGER
--   CHECK (semester IS NULL OR (semester >= 1 AND semester <= 12));
--
-- -- Tag all existing subjects as Semester 3:
-- UPDATE subjects SET semester = 3 WHERE semester IS NULL;
--
-- -- (Optional) Set initial active semester in app_settings:
-- INSERT INTO app_settings (key, value) VALUES ('active_semester', '4')
--   ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;

