import { useState, useMemo, useCallback, useEffect } from 'react';
import { format, addMonths, subMonths, addWeeks, subWeeks, startOfWeek, endOfWeek } from 'date-fns';
import Header from '../components/layout/Header';
import Footer from '../components/layout/Footer';
import CalendarControls from '../components/calendar/CalendarControls';
import CalendarGrid from '../components/calendar/CalendarGrid';
import CalendarWeekView from '../components/calendar/CalendarWeekView';
import CalendarAgendaView from '../components/calendar/CalendarAgendaView';
import CalendarSidebar from '../components/calendar/CalendarSidebar';
import LoadingState from '../components/ui/LoadingState';
import ErrorState from '../components/ui/ErrorState';
import { useCalendarPosts } from '../hooks/useCalendar';
import { useSubjects } from '../hooks/useSubjects';
import { useActiveSemester } from '../hooks/useActiveSemester';
import { CalendarClock } from 'lucide-react';

export default function CalendarPage() {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [viewMode, setViewMode] = useState('month'); // 'month' | 'week' | 'agenda'
  const [selectedDate, setSelectedDate] = useState(() => format(new Date(), 'yyyy-MM-dd'));
  const [selectedSubject, setSelectedSubject] = useState(null);

  // Search state for Header
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState('');

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const { posts, loading, error } = useCalendarPosts(year, month);
  const { subjects } = useSubjects();
  const { activeSemester } = useActiveSemester();

  // Show active-semester subjects in the calendar filter bar, PLUS any subject that has posts in this viewed month
  const calendarSubjects = useMemo(() => {
    if (!activeSemester) return subjects;
    const postSubjectIds = new Set(posts.map((p) => p.subject_id).filter(Boolean));
    return subjects.filter((s) => !s.semester || s.semester === activeSemester || postSubjectIds.has(s.id));
  }, [subjects, activeSemester, posts]);

  useEffect(() => {
    document.title = 'Calendar — BatchHub';
  }, []);

  // Determine whether the user is browsing a past month (strictly before the current month)
  const isPastMonth = useMemo(() => {
    const now = new Date();
    return year < now.getFullYear() || (year === now.getFullYear() && month < now.getMonth());
  }, [year, month]);

  // Filter posts by subject & search query (consistent across Month, Week, and Agenda views)
  const filteredPosts = useMemo(() => {
    let result = posts;
    if (selectedSubject) {
      result = result.filter((p) => p.subject_id === selectedSubject);
    }
    if (search.trim()) {
      const q = search.toLowerCase().trim();
      const subjectMap = new Map((subjects || []).map((s) => [s.id, s]));
      result = result.filter((p) => {
        const subj = p.subject_id ? subjectMap.get(p.subject_id) : null;
        return (
          p.title?.toLowerCase().includes(q) ||
          p.content?.toLowerCase().includes(q) ||
          p.tags?.some((t) => t.toLowerCase().includes(q)) ||
          subj?.name?.toLowerCase().includes(q) ||
          subj?.code?.toLowerCase().includes(q) ||
          p.subjects?.name?.toLowerCase().includes(q) ||
          p.subjects?.code?.toLowerCase().includes(q)
        );
      });
    }
    return result;
  }, [posts, selectedSubject, search, subjects]);

  // Posts strictly within the currently visible Mon–Sun week (used for Week view subject counts)
  const weekPosts = useMemo(() => {
    const start = startOfWeek(currentDate, { weekStartsOn: 1 });
    const end = endOfWeek(currentDate, { weekStartsOn: 1 });
    return posts.filter((p) => {
      if (!p.due_date) return false;
      const d = new Date(p.due_date);
      return d >= start && d <= end;
    });
  }, [posts, currentDate]);

  // Posts shown inside the Agenda view: strictly scoped to the displayed month.
  // When browsing a past month, show that month's past/archived deadlines too.
  // When browsing current/future month, keep upcoming deadlines if any exist, otherwise show all deadlines for that month.
  const agendaPosts = useMemo(() => {
    const inMonth = filteredPosts.filter((p) => {
      if (!p.due_date) return false;
      const d = new Date(p.due_date);
      return d.getFullYear() === year && d.getMonth() === month;
    });
    if (isPastMonth) return inMonth;
    const now = Date.now();
    const upcoming = inMonth.filter((p) => p.status !== 'archived' && new Date(p.due_date).getTime() >= now);
    return upcoming.length > 0 ? upcoming : inMonth;
  }, [filteredPosts, isPastMonth, year, month]);

  // Group posts by date key (YYYY-MM-DD) — never wiped by Agenda filtering
  const postsByDate = useMemo(() => {
    const grouped = {};
    for (const post of filteredPosts) {
      if (!post.due_date) continue;
      const d = new Date(post.due_date);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(post);
    }
    return grouped;
  }, [filteredPosts]);

  // Count posts by subject for filter chips (scoped to the visible Month / Week / Agenda range)
  const postCountBySubject = useMemo(() => {
    const counts = {};
    const sourcePosts =
      viewMode === 'agenda'
        ? agendaPosts
        : viewMode === 'week'
          ? weekPosts
          : posts;
    for (const post of sourcePosts) {
      if (post.subject_id) {
        counts[post.subject_id] = (counts[post.subject_id] || 0) + 1;
      }
    }
    return counts;
  }, [posts, viewMode, agendaPosts, weekPosts]);

  // Total count for the active view scope
  const activeViewTotal = useMemo(() => {
    if (viewMode === 'agenda') return agendaPosts.length;
    if (viewMode === 'week') {
      return selectedSubject
        ? weekPosts.filter((p) => p.subject_id === selectedSubject).length
        : weekPosts.length;
    }
    return filteredPosts.length;
  }, [viewMode, agendaPosts, weekPosts, filteredPosts, selectedSubject]);

  // Anchor Week view to selectedDate when switching from Month/Agenda if selectedDate belongs to the displayed month
  const handleViewModeChange = useCallback((nextMode) => {
    if (nextMode === 'week' && selectedDate) {
      const [sy, sm, sd] = selectedDate.split('-').map(Number);
      if (sy === year && sm - 1 === month && sd) {
        setCurrentDate(new Date(sy, sm - 1, sd));
      }
    }
    setViewMode(nextMode);
  }, [selectedDate, year, month]);

  // Selected date posts
  const selectedPosts = selectedDate ? (postsByDate[selectedDate] || []) : [];

  // Navigation Handlers adapting to current view mode
  const handlePrev = useCallback(() => {
    setCurrentDate((prev) => {
      if (viewMode === 'week') {
        return subWeeks(prev, 1);
      }
      return subMonths(prev, 1);
    });
    setSelectedDate(null);
  }, [viewMode]);

  const handleNext = useCallback(() => {
    setCurrentDate((prev) => {
      if (viewMode === 'week') {
        return addWeeks(prev, 1);
      }
      return addMonths(prev, 1);
    });
    setSelectedDate(null);
  }, [viewMode]);

  const handleToday = useCallback(() => {
    const today = new Date();
    setCurrentDate(today);
    setSelectedDate(format(today, 'yyyy-MM-dd'));
  }, []);

  const handleSelectDate = useCallback((dateKey) => {
    setSelectedDate(dateKey);
    if (window.innerWidth < 1024 && viewMode === 'month') {
      setTimeout(() => {
        const el = document.getElementById('calendar-inspector-target');
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 50);
    }
  }, [viewMode]);

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--color-bg)]">
      <Header />

      <main className="flex-1 mx-auto w-full max-w-[1400px] px-3 sm:px-6 py-4 sm:py-6 space-y-4 sm:space-y-5">
        {/* Page Title */}
        <div className="animate-fade-in pb-3 sm:pb-4 border-b border-[var(--color-border)]">
          <div className="flex items-center gap-1.5 text-[10px] font-mono text-[var(--color-text-dim)] uppercase tracking-widest mb-1">
            <CalendarClock size={12} />
            <span>ACADEMIC TIMETABLE</span>
          </div>
          <h1 className="text-[1.75rem] sm:text-[2.25rem] md:text-[2.75rem] font-display font-semibold text-[var(--color-text)] tracking-[-0.025em] leading-[1.08]">
            Deadlines &amp; Schedule
          </h1>
        </div>

        {/* Controls */}
        <div className="animate-fade-in">
          <CalendarControls
            currentDate={currentDate}
            viewMode={viewMode}
            onViewModeChange={handleViewModeChange}
            onPrev={handlePrev}
            onNext={handleNext}
            onToday={handleToday}
            subjects={calendarSubjects}
            selectedSubject={selectedSubject}
            onSubjectChange={setSelectedSubject}
            postCountBySubject={postCountBySubject}
            totalPosts={activeViewTotal}
            search={search}
            onSearchChange={setSearch}
            searchOpen={searchOpen}
            onToggleSearch={() => setSearchOpen((prev) => !prev)}
            fullWidth
            subjectFilterMode="select"
            activeSemester={activeSemester}
          />
        </div>

        {/* Main content */}
        {error ? (
          <ErrorState message={error} />
        ) : loading ? (
          <LoadingState />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start animate-fade-in">
            {/* Primary Calendar View Area (8 cols on large) */}
            <div className="lg:col-span-8 min-w-0">
              {viewMode === 'month' && (
                <CalendarGrid
                  year={year}
                  month={month}
                  postsByDate={postsByDate}
                  selectedDate={selectedDate}
                  onSelectDate={handleSelectDate}
                />
              )}

              {viewMode === 'week' && (
                <CalendarWeekView
                  currentDate={currentDate}
                  postsByDate={postsByDate}
                  selectedDate={selectedDate}
                  onSelectDate={handleSelectDate}
                />
              )}

              {viewMode === 'agenda' && (
                <CalendarAgendaView
                  posts={agendaPosts}
                  selectedSubject={selectedSubject}
                  onSubjectChange={setSelectedSubject}
                  includePast={isPastMonth || agendaPosts.some((p) => p.status === 'archived' || (p.due_date && new Date(p.due_date).getTime() < Date.now()))}
                />
              )}
            </div>

            {/* Sidebar (4 cols on large) */}
            <div className="lg:col-span-4 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-200px)] lg:overflow-y-auto lg:pr-1 min-w-0">
              <CalendarSidebar
                selectedDate={selectedDate}
                selectedPosts={selectedPosts}
                allPosts={filteredPosts}
                onSelectDate={handleSelectDate}
              />
            </div>
          </div>
        )}
      </main>

      <Footer />
    </div>
  );
}
