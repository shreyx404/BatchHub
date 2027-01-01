
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Routes, Route, useNavigate, useParams, Link } from 'react-router-dom';
import { Menu, FileText, BookOpen, Plus, TrendingUp, Eye, Archive, FolderOpen, Layers, AlertTriangle } from 'lucide-react';
import ThemeToggle from '../components/ui/ThemeToggle';
import AdminLogin from '../components/admin/AdminLogin';
import AdminSidebar from '../components/admin/AdminSidebar';
import PostForm from '../components/admin/PostForm';
import PostTable from '../components/admin/PostTable';
import SubjectManager from '../components/admin/SubjectManager';
import NotesManager from '../components/admin/NotesManager';
import AdminCalendar from '../components/admin/AdminCalendar';
import SettingsManager from '../components/admin/SettingsManager';

import DeadlineBanner from '../components/posts/DeadlineBanner';
import NoticesSection from '../components/posts/NoticesSection';
import PinnedSection from '../components/posts/PinnedSection';
import PostGrid from '../components/posts/PostGrid';
import LoadingState from '../components/ui/LoadingState';
import ErrorState from '../components/ui/ErrorState';
import { useAdmin } from '../hooks/useAdmin';
import {
  AUTO_ARCHIVE_CUTOFF_MS,
  fetchAllPosts,
  fetchPost,
  peekAllPosts,
  peekPost,
} from '../lib/api';
import { subscribeCache } from '../lib/cache';
import { useSubjects } from '../hooks/useSubjects';
import { useActiveSemester } from '../hooks/useActiveSemester';
import { isSubjectVisibleInSemester } from '../lib/semesters';

export default function AdminPage() {
  const { isAuthenticated, login, logout } = useAdmin();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/admin');
  };

  if (!isAuthenticated) {
    return <AdminLogin onLogin={login} />;
  }

  return (
    <div className="h-dvh max-h-dvh flex bg-[var(--color-bg)] overflow-hidden">
      <AdminSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        onLogout={handleLogout}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {/* Top bar */}
        <header className="h-14 border-b border-[var(--color-border)] flex items-center justify-between px-3 sm:px-4 shrink-0 pt-safe">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="p-2 min-h-[40px] min-w-[40px] flex items-center justify-center hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)] lg:hidden text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors"
              aria-label="Open sidebar"
            >
              <Menu size={20} />
            </button>
            <span className="text-[var(--text-xs)] sm:text-[var(--text-sm)] font-medium text-[var(--color-text-muted)] tracking-[0.01em]">
              Admin Dashboard
            </span>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
          </div>
        </header>

        {/* Content */}
        <main className="flex-1 p-3.5 sm:p-6 overflow-y-auto pb-safe">
          <Routes>
            <Route path="/" element={<AdminDashboard />} />
            <Route path="/create" element={<PostForm />} />
            <Route path="/edit/:id" element={<EditPostWrapper />} />
            <Route path="/posts" element={<PostTable />} />
            <Route path="/subjects" element={<SubjectManager />} />
            <Route path="/notes" element={<NotesManager />} />
            <Route path="/calendar" element={<AdminCalendar />} />
            <Route path="/settings" element={<SettingsManager />} />
          </Routes>

        </main>
      </div>
    </div>
  );
}

/* ── Dashboard Home ── */
function AdminDashboard() {
  const [allPosts, setAllPosts] = useState(() => peekAllPosts() || []);
  const [postsLoading, setPostsLoading] = useState(() => !peekAllPosts());
  const [postsError, setPostsError] = useState(null);
  const forceRefreshRef = useRef(false);
  const [refreshTick, setRefreshTick] = useState(0);
  const { subjects } = useSubjects();
  const { activeSemester } = useActiveSemester();
  const navigate = useNavigate();

  const visibleSubjectCount = useMemo(
    () => subjects.filter((s) => isSubjectVisibleInSemester(s, activeSemester)).length,
    [subjects, activeSemester]
  );

  const refetch = useCallback(() => {
    forceRefreshRef.current = true;
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    return subscribeCache('posts', () => setRefreshTick((t) => t + 1));
  }, []);

  useEffect(() => {
    let cancelled = false;
    const forceRefresh = forceRefreshRef.current;
    forceRefreshRef.current = false;

    const cached = !forceRefresh ? peekAllPosts() : null;
    if (cached) {
      setAllPosts(cached);
      setPostsLoading(false);
    } else if (!allPosts.length) {
      setPostsLoading(true);
    }

    fetchAllPosts({ forceRefresh })
      .then((data) => {
        if (!cancelled) {
          setAllPosts(data || []);
          setPostsError(null);
        }
      })
      .catch((err) => {
        console.error('Failed to load dashboard stats:', err);
        if (!cancelled && !cached) setPostsError(err.message || 'Failed to load dashboard');
      })
      .finally(() => {
        if (!cancelled) setPostsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [refreshTick]);

  const stats = useMemo(() => ({
    total: allPosts.length,
    published: allPosts.filter((p) => p.status === 'published').length,
    draft: allPosts.filter((p) => p.status === 'draft').length,
    archived: allPosts.filter((p) => p.status === 'archived').length,
  }), [allPosts]);

  // Derive student feed preview & upcoming deadlines from the single fetchAllPosts() response
  const { posts, deadlines } = useMemo(() => {
    const now = new Date();
    const archiveCutoff = new Date(now.getTime() - AUTO_ARCHIVE_CUTOFF_MS);

    const active = allPosts
      .filter((p) => {
        if (p.status !== 'published') return false;
        if (p.due_date && new Date(p.due_date) < archiveCutoff) return false;
        return true;
      })
      .map((post) => {
        if (post.is_pinned) {
          if (post.pinned_until && new Date(post.pinned_until) < now) {
            return { ...post, is_pinned: false };
          }
          if (!post.pinned_until && post.due_date && new Date(post.due_date) < now) {
            return { ...post, is_pinned: false };
          }
        }
        return post;
      })
      .sort((a, b) => {
        if (a.is_pinned !== b.is_pinned) return b.is_pinned ? 1 : -1;
        if (a.due_date && b.due_date) {
          const diff = new Date(a.due_date) - new Date(b.due_date);
          if (diff !== 0) return diff;
          return new Date(a.created_at) - new Date(b.created_at);
        }
        if (a.due_date && !b.due_date) return -1;
        if (!a.due_date && b.due_date) return 1;
        return new Date(a.created_at) - new Date(b.created_at);
      });

    const nowMs = now.getTime();
    const upcoming = active
      .filter((p) => p.due_date && new Date(p.due_date).getTime() > nowMs)
      .sort((a, b) => new Date(a.due_date) - new Date(b.due_date))
      .slice(0, 10);

    return { posts: active, deadlines: upcoming };
  }, [allPosts]);

  const deadlinesLoading = postsLoading;

  // Categorise posts exactly like HomePage's structured view
  const { noticePosts, pinnedPosts, withDeadline, withoutDeadline } = useMemo(() => {
    // 1. Notices & Important (highlighted at top)
    const notices = posts.filter((p) => p.type === 'notice' || p.type === 'important');
    const noticeIds = new Set(notices.map((p) => p.id));

    // 2. Pinned posts (excluding ones already in notices)
    const pinned = posts.filter((p) => p.is_pinned && !noticeIds.has(p.id));
    const pinnedIds = new Set(pinned.map((p) => p.id));

    // 3 & 4. Remaining posts (not notice/important, not pinned)
    const rest = posts.filter((p) => !noticeIds.has(p.id) && !pinnedIds.has(p.id));

    // Posts WITH due dates — sorted ascending (soonest deadline first)
    const hasDue = rest
      .filter((p) => p.due_date)
      .sort((a, b) => new Date(a.due_date) - new Date(b.due_date));

    // Posts WITHOUT due dates — sorted by created_at ascending (first come first serve)
    const noDue = rest
      .filter((p) => !p.due_date)
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

    return { noticePosts: notices, pinnedPosts: pinned, withDeadline: hasDue, withoutDeadline: noDue };
  }, [posts]);

  const cards = [
    {
      label: 'Total Posts', value: stats.total, icon: FileText,
      color: 'var(--color-accent)', bg: 'var(--color-accent)',
      to: '/admin/posts?status=all',
    },
    {
      label: 'Published', value: stats.published, icon: TrendingUp,
      color: '#10b981', bg: '#10b981',
      to: '/admin/posts?status=published',
    },
    {
      label: 'Drafts', value: stats.draft, icon: FileText,
      color: '#f59e0b', bg: '#f59e0b',
      to: '/admin/posts?status=draft',
    },
    {
      label: 'Archived', value: stats.archived, icon: Archive,
      color: '#8888a0', bg: '#8888a0',
      to: '/admin/posts?status=archived',
    },
    {
      label: 'Subjects',
      value: subjects.length,
      sublabel: activeSemester ? `${visibleSubjectCount} on Home (Sem ${activeSemester})` : 'Across all semesters',
      icon: BookOpen,
      color: '#3b82f6', bg: '#3b82f6',
      to: '/admin/subjects',
    },
  ];

  return (
    <div className="space-y-5 sm:space-y-6 animate-fade-in">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h2 className="text-lg sm:text-xl font-display font-medium text-[var(--color-text)] tracking-[-0.01em]">Dashboard</h2>
          <Link
            to="/admin/settings"
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[28px] text-[10px] font-mono uppercase tracking-[0.05em] border transition-colors ${
              activeSemester && visibleSubjectCount === 0
                ? 'border-[var(--color-amber)]/50 bg-[var(--color-amber-dim)] text-[var(--color-amber)]'
                : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:border-[var(--color-border-light)] hover:text-[var(--color-text)]'
            }`}
            title="Change active semester in Settings"
          >
            <Layers size={11} />
            {activeSemester
              ? `Active: Sem ${activeSemester} · ${visibleSubjectCount} subject${visibleSubjectCount === 1 ? '' : 's'}`
              : 'All Semesters Active'}
          </Link>
        </div>
        <button
          onClick={() => navigate('/admin/create')}
          className="btn-primary flex items-center gap-1.5 px-3.5 sm:px-4 py-2 min-h-[38px] active:scale-[0.98] text-[length:var(--text-xs)] sm:text-[length:var(--text-sm)] font-medium transition-all tracking-[0.005em]"
        >
          <Plus size={14} />
          New Post
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3 stagger-children">
        {cards.map(({ label, value, sublabel, icon: Icon, color, bg, to }) => (
          <div
            key={label}
            onClick={() => to && navigate(to)}
            className="border border-[var(--color-border)] bg-[var(--color-surface)] p-3.5 sm:p-4 cursor-pointer hover:border-[var(--color-border-light)] hover:bg-[var(--color-surface-2)]/40 active:scale-[0.98] transition-all group"
          >
            <div
              className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center mb-2.5 sm:mb-3"
              style={{ background: bg + '15' }}
            >
              <Icon size={16} style={{ color }} />
            </div>
            <p className="text-xl sm:text-2xl font-display font-semibold text-[var(--color-text)] tracking-[-0.02em]">{value}</p>
            <p className="text-[9.5px] sm:text-[10px] text-[var(--color-text-muted)] group-hover:text-[var(--color-text)] mt-0.5 tracking-[0.03em] uppercase font-medium transition-colors">{label}</p>
            {sublabel && (
              <p className="text-[9px] font-mono text-[var(--color-text-dim)] mt-0.5 truncate">{sublabel}</p>
            )}
          </div>
        ))}
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <QuickAction
          icon={Plus}
          label="Create New Post"
          description="Add an assignment, notice, or update"
          onClick={() => navigate('/admin/create')}
        />
        <QuickAction
          icon={FileText}
          label="Manage Posts"
          description="View, edit, or archive existing posts"
          onClick={() => navigate('/admin/posts')}
        />
        <QuickAction
          icon={FolderOpen}
          label="College Material Link"
          description="Update Google Drive study material link"
          onClick={() => navigate('/admin/settings')}
        />
      </div>


      {/* ── Student View Preview ── */}
      <div className="border border-[var(--color-border)] bg-[var(--color-bg)] overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-b border-[var(--color-border)] bg-[var(--color-surface)]">
          <div className="flex items-center gap-2 flex-wrap">
            <Eye size={14} className="text-[var(--color-accent)]" />
            <span className="text-[10px] font-medium text-[var(--color-text)] tracking-[0.08em] uppercase">
              Student View
            </span>
            <span className="text-[10px] font-light text-[var(--color-text-dim)] tracking-[0.01em]">
              — What students see on the homepage
            </span>
          </div>
          {activeSemester && visibleSubjectCount === 0 && (
            <Link
              to="/admin/subjects"
              className="inline-flex items-center gap-1.5 text-[10px] font-mono text-[var(--color-amber)] hover:underline"
            >
              <AlertTriangle size={12} />
              <span>Subject filter bar hidden (0 subjects in Sem {activeSemester})</span>
            </Link>
          )}
        </div>

        {/* Feed content */}
        <div className="p-5 space-y-6 max-h-[70vh] overflow-y-auto">
          {postsError ? (
            <ErrorState message={postsError} onRetry={refetch} />
          ) : postsLoading ? (
            <LoadingState />
          ) : (
            <>
              {/* Deadline banner */}
              {!deadlinesLoading && deadlines.length > 0 && (
                <DeadlineBanner deadlines={deadlines} />
              )}

              {/* All Updates heading */}
              {posts.length > 0 && (
                <div className="flex items-center gap-2">
                  <h3 className="text-[var(--text-sm)] font-medium tracking-[0.02em] text-[var(--color-text)]">
                    All Updates
                  </h3>
                  <span className="text-[var(--text-xs)] font-light text-[var(--color-text-dim)]">
                    ({posts.length})
                  </span>
                </div>
              )}

              {/* 1. Notices & Important */}
              <NoticesSection posts={noticePosts} />

              {/* 2. Pinned posts */}
              <PinnedSection posts={pinnedPosts} />

              {/* 3. Posts with due dates — ascending by deadline */}
              {withDeadline.length > 0 && (
                <div className="space-y-0">
                  <div className="flex items-center gap-2 mb-3">
                    <h3 className="text-[10px] font-medium text-[var(--color-text-dim)] tracking-[0.1em] uppercase">
                      Upcoming Deadlines
                    </h3>
                    <span className="text-[10px] font-light text-[var(--color-text-dim)]">
                      ({withDeadline.length})
                    </span>
                  </div>
                  <PostGrid posts={withDeadline} loading={false} />
                </div>
              )}

              {/* 4. Posts without due dates — FCFS */}
              {withoutDeadline.length > 0 && (
                <div className="space-y-0">
                  <div className="flex items-center gap-2 mb-3">
                    <h3 className="text-[10px] font-medium text-[var(--color-text-dim)] tracking-[0.1em] uppercase">
                      General Updates
                    </h3>
                    <span className="text-[10px] font-light text-[var(--color-text-dim)]">
                      ({withoutDeadline.length})
                    </span>
                  </div>
                  <PostGrid posts={withoutDeadline} loading={false} />
                </div>
              )}

              {/* Empty state */}
              {posts.length === 0 && (
                <PostGrid posts={[]} loading={false} />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function QuickAction({ icon: Icon, label, description, onClick }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-4 px-5 py-4 bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[var(--color-accent)] text-left transition-all group"
    >
      <div className="w-10 h-10 bg-[var(--color-accent-glow)] flex items-center justify-center shrink-0 group-hover:bg-[var(--color-accent)]/20 transition-colors">
        <Icon size={18} className="text-[var(--color-accent)]" />
      </div>
      <div>
        <p className="text-[var(--text-sm)] font-medium text-[var(--color-text)] group-hover:text-[var(--color-accent-hover)] transition-colors duration-300 tracking-[0.005em]">
          {label}
        </p>
        <p className="text-[10px] font-light text-[var(--color-text-dim)] tracking-[0.01em]">{description}</p>
      </div>
    </button>
  );
}

/* ── Edit Post Wrapper ── */
function EditPostWrapper() {
  const { id } = useParams();
  const [post, setPost] = useState(() => peekPost(id));
  const [loading, setLoading] = useState(() => !peekPost(id));
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    const cached = peekPost(id);
    if (cached) {
      setPost(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }

    fetchPost(id)
      .then((data) => {
        if (!cancelled) setPost(data);
      })
      .catch(() => {
        if (!cancelled && !cached) navigate('/admin/posts');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [id, navigate]);

  if (loading) return <div className="flex justify-center py-16"><div className="w-6 h-6 rounded-full border-2 border-[var(--color-border)] border-t-[var(--color-accent)] animate-spin" /></div>;
  if (!post) return null;

  return <PostForm existingPost={post} onSaved={() => navigate('/admin/posts')} />;
}
