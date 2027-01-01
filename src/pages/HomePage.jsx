import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Archive } from 'lucide-react';
import Header from '../components/layout/Header';
import Footer from '../components/layout/Footer';
import SearchBar from '../components/ui/SearchBar';
import FilterBar, { ActiveFilterChips } from '../components/ui/FilterBar';
import PostGrid from '../components/posts/PostGrid';
import DeadlineBanner from '../components/posts/DeadlineBanner';
import PinnedSection from '../components/posts/PinnedSection';
import NoticesSection from '../components/posts/NoticesSection';
import LoadingState from '../components/ui/LoadingState';
import ErrorState from '../components/ui/ErrorState';
import EmptyState from '../components/ui/EmptyState';
import { usePosts, useUpcomingDeadlines } from '../hooks/usePosts';
import { useSubjects } from '../hooks/useSubjects';
import { useActiveSemester } from '../hooks/useActiveSemester';
import { APP_NAME, APP_TAGLINE } from '../lib/constants';

export default function HomePage() {
  const [searchParams, setSearchParams] = useSearchParams();

  // Read initial filter values from URL params
  const initialType = searchParams.get('type') || null;
  const initialSubject = searchParams.get('subject') || null;
  const initialQuery = searchParams.get('q') || '';

  const [search, setSearch] = useState(initialQuery);
  const [debouncedSearch, setDebouncedSearch] = useState(initialQuery);
  const [selectedType, setSelectedType] = useState(initialType);
  const [selectedSubject, setSelectedSubject] = useState(initialSubject);

  const searchTimerRef = useRef(null);

  useEffect(() => {
    document.title = `${APP_NAME} — Your Batch, Organized`;
  }, []);

  // Sync local filter/search state when URL params change externally (e.g. clicking Header logo -> "/")
  useEffect(() => {
    const urlType = searchParams.get('type') || null;
    const urlSubject = searchParams.get('subject') || null;
    const urlQuery = searchParams.get('q') || '';
    if (urlType !== selectedType) setSelectedType(urlType);
    if (urlSubject !== selectedSubject) setSelectedSubject(urlSubject);
    if (urlQuery !== debouncedSearch) {
      clearTimeout(searchTimerRef.current);
      setSearch(urlQuery);
      setDebouncedSearch(urlQuery);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  // Helper to sync state to URL
  const updateUrlParams = useCallback((type, subject, query) => {
    const params = new URLSearchParams();
    if (type) params.set('type', type);
    if (subject) params.set('subject', subject);
    if (query && query.trim()) params.set('q', query.trim());
    setSearchParams(params, { replace: true });
  }, [setSearchParams]);

  const handleTypeChange = useCallback((newType) => {
    setSelectedType(newType);
    updateUrlParams(newType, selectedSubject, debouncedSearch);
  }, [selectedSubject, debouncedSearch, updateUrlParams]);

  const handleSubjectChange = useCallback((newSubject) => {
    setSelectedSubject(newSubject);
    updateUrlParams(selectedType, newSubject, debouncedSearch);
  }, [selectedType, debouncedSearch, updateUrlParams]);

  const handleSearch = useCallback((val) => {
    setSearch(val);
    clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => {
      setDebouncedSearch(val);
      updateUrlParams(selectedType, selectedSubject, val);
    }, 150);
  }, [selectedType, selectedSubject, updateUrlParams]);

  const filters = useMemo(
    () => ({ type: selectedType, subjectId: selectedSubject, search: debouncedSearch }),
    [selectedType, selectedSubject, debouncedSearch]
  );

  // Only show structured sections when no filters are active
  const showStructured = !selectedType && !selectedSubject && !debouncedSearch;

  const { posts, loading, error, refetch } = usePosts(filters);
  // When unfiltered, derive upcoming deadlines directly from `posts` to avoid a duplicate DB round trip
  const { deadlines: fetchedDeadlines, loading: fetchedDeadlinesLoading } = useUpcomingDeadlines({
    enabled: !showStructured,
  });
  const { subjects } = useSubjects();
  const { activeSemester } = useActiveSemester();

  // Only show subjects from the active semester in the Home feed filter bar
  // (Subjects with no semester assigned remain visible so nothing breaks before migration)
  const visibleSubjects = useMemo(() => {
    if (!activeSemester) return subjects;
    return subjects.filter((s) => !s.semester || s.semester === activeSemester);
  }, [subjects, activeSemester]);

  const deadlines = useMemo(() => {
    if (!showStructured) return fetchedDeadlines;
    const nowMs = Date.now();
    return posts
      .filter((p) => p.status === 'published' && p.due_date && new Date(p.due_date).getTime() > nowMs)
      .sort((a, b) => new Date(a.due_date) - new Date(b.due_date))
      .slice(0, 10);
  }, [showStructured, posts, fetchedDeadlines]);

  const deadlinesLoading = showStructured ? loading : fetchedDeadlinesLoading;

  // Live stats for hero
  const stats = useMemo(() => {
    const now = new Date();
    const weekFromNow = new Date(now);
    weekFromNow.setDate(weekFromNow.getDate() + 7);

    const dueThisWeek = posts.filter((p) => {
      if (!p.due_date) return false;
      const d = new Date(p.due_date);
      return d >= now && d <= weekFromNow;
    }).length;

    return { total: posts.length, dueThisWeek };
  }, [posts]);

  // Categorise posts for structured "All Updates" view
  const { noticePosts, pinnedPosts, withDeadline, withoutDeadline, remainingPosts } = useMemo(() => {
    if (!showStructured) {
      // Filtered view: sort by due date ascending (soonest first), with no-due-date posts at the very last
      const sorted = [...posts].sort((a, b) => {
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
      return { noticePosts: [], pinnedPosts: [], withDeadline: [], withoutDeadline: [], remainingPosts: sorted };
    }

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

    return { noticePosts: notices, pinnedPosts: pinned, withDeadline: hasDue, withoutDeadline: noDue, remainingPosts: [] };
  }, [posts, showStructured]);

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--color-bg)]">
      <Header />

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-5 py-4 sm:py-6">
        {/* ── Compact Intro Strip (branding lives in sticky Header) ── */}
        <div className="animate-fade-in pt-0 pb-4 sm:pb-5 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1.5 sm:gap-4">
          <h1 className="sr-only">{APP_NAME}</h1>
          <p
            className="text-[length:var(--text-sm)] sm:text-[length:var(--text-base)] font-light text-[var(--color-text-muted)] tracking-[0.02em] leading-relaxed uppercase text-balance"
            style={{ fontVariant: 'all-small-caps' }}
          >
            {APP_TAGLINE}
          </p>
          {/* Live stats */}
          {!loading && posts.length > 0 && (
            <div className="flex items-center gap-3 shrink-0">
              <span className="text-[length:var(--text-xs)] font-mono tracking-[0.06em] uppercase text-[var(--color-text-muted)]">
                {stats.total} active
              </span>
              {stats.dueThisWeek > 0 && (
                <>
                  <span className="text-[var(--color-text-dim)]" aria-hidden="true">·</span>
                  <span className="text-[length:var(--text-xs)] font-mono tracking-[0.06em] uppercase text-[var(--color-amber)]">
                    {stats.dueThisWeek} due this week
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        <div className="space-y-8 sm:space-y-10 md:space-y-12">
          {/* ── Deadline Banner ── */}
          {!deadlinesLoading && deadlines.length > 0 && (
            <DeadlineBanner deadlines={deadlines} />
          )}

          {/* ── Search & Filters ── */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 w-full sm:max-w-xl">
              <div className="flex-1 min-w-0">
                <SearchBar value={search} onChange={handleSearch} />
              </div>
              <FilterBar
                selectedType={selectedType}
                onTypeChange={handleTypeChange}
                selectedSubject={selectedSubject}
                onSubjectChange={handleSubjectChange}
                subjects={visibleSubjects}
                onReset={() => {
                  setSelectedType(null);
                  setSelectedSubject(null);
                  updateUrlParams(null, null, debouncedSearch);
                }}
              />
            </div>

            <ActiveFilterChips
              selectedType={selectedType}
              onClearType={() => handleTypeChange(null)}
              selectedSubject={selectedSubject}
              onClearSubject={() => handleSubjectChange(null)}
              subjects={visibleSubjects}
              onClearAll={() => {
                setSelectedType(null);
                setSelectedSubject(null);
                updateUrlParams(null, null, debouncedSearch);
              }}
            />
          </div>

          {/* ── Main Content ── */}
          {error ? (
            <ErrorState message={error} onRetry={refetch} />
          ) : loading ? (
            <LoadingState />
          ) : showStructured ? (
            <div className="space-y-8 sm:space-y-10 md:space-y-12">
              {/* All Updates heading */}
              {posts.length > 0 && (
                <div className="section-divider">
                  <span>All Updates · {posts.length}</span>
                </div>
              )}

              {/* 1. Notices & Important — highlighted section */}
              {noticePosts.length > 0 && (
                <NoticesSection posts={noticePosts} />
              )}

              {/* 2. Pinned posts */}
              {pinnedPosts.length > 0 && (
                <PinnedSection posts={pinnedPosts} />
              )}

              {/* 3. Posts with due dates — ascending by deadline */}
              {withDeadline.length > 0 && (
                <div>
                  <div className="section-divider mb-5 sm:mb-6">
                    <span>Upcoming Deadlines · {withDeadline.length}</span>
                  </div>
                  <PostGrid posts={withDeadline} loading={false} />
                </div>
              )}

              {/* 4. Posts without due dates — FCFS (created_at ascending) */}
              {withoutDeadline.length > 0 && (
                <div>
                  <div className="section-divider mb-5 sm:mb-6">
                    <span>General Updates · {withoutDeadline.length}</span>
                  </div>
                  <PostGrid posts={withoutDeadline} loading={false} />
                </div>
              )}

              {/* Empty state when no posts at all */}
              {posts.length === 0 && (
                <EmptyState
                  icon={Archive}
                  title="No active updates right now"
                  description="Everything published so far has moved to the archive. Check back later for new announcements and deadlines."
                  action={
                    <Link
                      to="/archive"
                      className="inline-flex items-center gap-2 px-4 py-2 min-h-[40px] border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-light)] text-[var(--text-xs)] font-mono uppercase tracking-[0.06em] text-[var(--color-text)] transition-colors"
                    >
                      <Archive size={13} />
                      Browse Archive
                    </Link>
                  }
                />
              )}
            </div>
          ) : (
            /* Filtered view — flat list, no sections */
            <PostGrid
              posts={remainingPosts.length > 0 ? remainingPosts : posts}
              loading={loading}
              emptyAction={
                <button
                  type="button"
                  onClick={() => {
                    clearTimeout(searchTimerRef.current);
                    setSearch('');
                    setDebouncedSearch('');
                    setSelectedType(null);
                    setSelectedSubject(null);
                    updateUrlParams(null, null, '');
                  }}
                  className="px-4 py-2 min-h-[40px] border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-light)] text-[var(--text-xs)] font-mono uppercase tracking-[0.06em] text-[var(--color-text)] transition-colors"
                >
                  Reset filters
                </button>
              }
            />
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
