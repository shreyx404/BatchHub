import { useMemo, useRef, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { format, startOfWeek, endOfWeek, isSameMonth, isSameYear } from 'date-fns';
import { normalizeSemester } from '../../lib/semesters';

function formatWeekRange(date) {
  const start = startOfWeek(date, { weekStartsOn: 1 });
  const end = endOfWeek(date, { weekStartsOn: 1 });
  if (isSameMonth(start, end)) {
    return `${format(start, 'MMM d')} – ${format(end, 'd, yyyy')}`;
  }
  if (isSameYear(start, end)) {
    return `${format(start, 'MMM d')} – ${format(end, 'MMM d, yyyy')}`;
  }
  return `${format(start, 'MMM d, yyyy')} – ${format(end, 'MMM d, yyyy')}`;
}

export default function CalendarControls({
  currentDate,
  viewMode = 'month',
  onViewModeChange,
  onPrev,
  onNext,
  onToday,
  subjects,
  selectedSubject,
  onSubjectChange,
  postCountBySubject,
  totalPosts,
  showStatusFilters = false,
  statusFilter = 'all',
  onStatusFilterChange,
  statusCounts = {},
  search = '',
  onSearchChange,
  searchOpen = false,
  onToggleSearch,
  fullWidth = false,
  subjectFilterMode = 'chips', // 'chips' | 'select'
  activeSemester = null,
}) {
  const searchInputRef = useRef(null);

  // Auto-focus input when search is opened
  useEffect(() => {
    if (searchOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [searchOpen]);

  // Keyboard shortcut: Ctrl+K or Cmd+K opens/focuses search, Esc clears or closes
  useEffect(() => {
    if (!onSearchChange) return;

    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (!searchOpen && onToggleSearch) {
          onToggleSearch();
        }
        setTimeout(() => {
          searchInputRef.current?.focus();
        }, 30);
      } else if (e.key === 'Escape' && (searchOpen || search)) {
        if (search) {
          onSearchChange('');
        } else if (onToggleSearch) {
          onToggleSearch();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [searchOpen, search, onSearchChange, onToggleSearch]);

  // Group subjects by semester for select dropdown mode
  const groupedSubjectOptions = useMemo(() => {
    if (subjectFilterMode !== 'select') return [];
    const groups = new Map();
    for (const s of subjects || []) {
      const sem = normalizeSemester(s.semester);
      const key = sem === null ? 'unassigned' : String(sem);
      if (!groups.has(key)) {
        groups.set(key, {
          key,
          sem,
          label:
            sem === null
              ? 'Unassigned / General'
              : activeSemester && sem === activeSemester
              ? `Semester ${sem} (Active)`
              : `Semester ${sem}`,
          subjects: [],
        });
      }
      groups.get(key).subjects.push(s);
    }

    return [...groups.values()].sort((a, b) => {
      if (a.sem === null && b.sem === null) return 0;
      if (a.sem === null) return 1;
      if (b.sem === null) return -1;
      if (activeSemester) {
        if (a.sem === activeSemester) return -1;
        if (b.sem === activeSemester) return 1;
      }
      return b.sem - a.sem;
    });
  }, [subjectFilterMode, subjects, activeSemester]);

  const hasActiveFilter = Boolean(
    selectedSubject || (showStatusFilters && statusFilter !== 'all') || search.trim()
  );

  const handleClearFilters = () => {
    if (selectedSubject) onSubjectChange(null);
    if (showStatusFilters && statusFilter !== 'all' && onStatusFilterChange) {
      onStatusFilterChange('all');
    }
    if (search && onSearchChange) onSearchChange('');
  };

  // Label for date navigator depending on active view mode
  const dateLabel = useMemo(() => {
    if (!currentDate) return '';
    if (viewMode === 'week') {
      return formatWeekRange(currentDate);
    }
    return format(currentDate, 'MMMM yyyy');
  }, [currentDate, viewMode]);

  const statusChips = showStatusFilters && onStatusFilterChange ? (
    <div className="flex items-center gap-1.5 overflow-x-auto touch-scroll py-0.5 min-w-0">
      <span className="text-[10px] font-mono text-[var(--color-text-dim)] uppercase tracking-[0.08em] shrink-0 mr-1">
        Status
      </span>
      <button
        type="button"
        onClick={() => onStatusFilterChange('all')}
        className={`px-2.5 py-1.5 min-h-[40px] sm:min-h-[36px] text-[10.5px] sm:text-[11px] font-mono uppercase tracking-[0.04em] border transition-colors whitespace-nowrap active:scale-[0.98] shrink-0 ${
          statusFilter === 'all'
            ? 'badge-inverse font-bold border-[var(--color-text)]'
            : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-light)]'
        }`}
      >
        All ({statusCounts.all ?? totalPosts})
      </button>
      <button
        type="button"
        onClick={() => onStatusFilterChange('published')}
        className={`px-2.5 py-1.5 min-h-[40px] sm:min-h-[36px] text-[10.5px] sm:text-[11px] font-mono uppercase tracking-[0.04em] border transition-colors whitespace-nowrap active:scale-[0.98] shrink-0 ${
          statusFilter === 'published'
            ? 'badge-inverse font-bold border-[var(--color-text)]'
            : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-light)]'
        }`}
      >
        Upcoming ({statusCounts.published ?? 0})
      </button>
      <button
        type="button"
        onClick={() => onStatusFilterChange('overdue')}
        className={`px-2.5 py-1.5 min-h-[40px] sm:min-h-[36px] text-[10.5px] sm:text-[11px] font-mono uppercase tracking-[0.04em] border transition-colors whitespace-nowrap active:scale-[0.98] shrink-0 ${
          statusFilter === 'overdue'
            ? 'bg-[#dc2626] text-white font-bold border-[#dc2626]'
            : (statusCounts.overdue ?? 0) > 0
            ? 'bg-[var(--color-surface)] border-red-500/40 dark:border-red-500/35 text-red-600 dark:text-red-400 hover:border-red-600 dark:hover:border-red-400'
            : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-light)]'
        }`}
      >
        Past Due ({statusCounts.overdue ?? 0})
      </button>
      <button
        type="button"
        onClick={() => onStatusFilterChange('archived')}
        className={`px-2.5 py-1.5 min-h-[40px] sm:min-h-[36px] text-[10.5px] sm:text-[11px] font-mono uppercase tracking-[0.04em] border transition-colors whitespace-nowrap active:scale-[0.98] shrink-0 ${
          statusFilter === 'archived'
            ? 'bg-zinc-600 text-white font-bold border-zinc-600'
            : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-light)]'
        }`}
      >
        Archived ({statusCounts.archived ?? 0})
      </button>
      {(statusCounts.draft > 0 || statusFilter === 'draft') && (
        <button
          type="button"
          onClick={() => onStatusFilterChange('draft')}
          className={`px-2.5 py-1.5 min-h-[40px] sm:min-h-[36px] text-[10.5px] sm:text-[11px] font-mono uppercase tracking-[0.04em] border transition-colors whitespace-nowrap active:scale-[0.98] shrink-0 ${
            statusFilter === 'draft'
              ? 'bg-amber-400 text-black font-bold border-amber-400'
              : 'bg-[var(--color-surface)] border-[var(--color-amber)]/40 text-[var(--color-amber)] hover:border-[var(--color-amber)]'
          }`}
        >
          Drafts ({statusCounts.draft ?? 0})
        </button>
      )}
    </div>
  ) : null;

  const subjectSelectControl = (
    <div className="flex items-center gap-2 w-full sm:w-auto min-w-0 max-w-full shrink-0">
      <label
        htmlFor="calendar-subject-filter"
        className="text-[10px] font-mono text-[var(--color-text-dim)] uppercase tracking-[0.08em] shrink-0"
      >
        Subject
      </label>
      <select
        id="calendar-subject-filter"
        value={selectedSubject || ''}
        onChange={(e) => onSubjectChange(e.target.value || null)}
        className="input-field !h-9 min-h-[40px] sm:min-h-[36px] flex-1 min-w-0 !w-auto sm:!w-[250px] lg:!w-[280px] sm:flex-none bg-[var(--color-surface)] text-[length:var(--text-xs)]"
      >
        <option value="">All Subjects ({totalPosts})</option>
        {groupedSubjectOptions.length > 1 || (groupedSubjectOptions.length === 1 && groupedSubjectOptions[0].sem !== null)
          ? groupedSubjectOptions.map((group) => (
              <optgroup key={group.key} label={group.label}>
                {group.subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.code ? `${subject.code} — ${subject.name}` : subject.name} ({postCountBySubject[subject.id] || 0})
                  </option>
                ))}
              </optgroup>
            ))
          : subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.code ? `${subject.code} — ${subject.name}` : subject.name} ({postCountBySubject[subject.id] || 0})
              </option>
            ))}
      </select>
      {hasActiveFilter && (
        <button
          type="button"
          onClick={handleClearFilters}
          className="px-2.5 py-1.5 min-h-[40px] sm:min-h-[36px] text-[10px] font-mono uppercase tracking-[0.05em] text-[var(--color-amber)] border border-[var(--color-amber)]/35 hover:bg-[var(--color-amber-dim)] transition-colors whitespace-nowrap shrink-0"
        >
          Reset
        </button>
      )}
    </div>
  );

  return (
    <div className={`space-y-3 w-full min-w-0 ${fullWidth ? '' : 'lg:w-auto'}`}>
      {/* Navigator & View Mode Bar */}
      <div
        className={`flex flex-col md:flex-row md:items-center gap-2.5 sm:gap-3 ${
          fullWidth ? 'justify-between' : 'justify-between lg:justify-end'
        }`}
      >
        {/* Left group: Date Navigator + TODAY Button */}
        <div className="flex items-center gap-2 w-full md:w-auto">
          <div className="flex items-center bg-[var(--color-surface)] border border-[var(--color-border)] flex-1 md:flex-initial justify-between">
            <button
              type="button"
              onClick={onPrev}
              className="px-3 py-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)] border-r border-[var(--color-border)] transition-colors"
              aria-label={viewMode === 'week' ? 'Previous week' : 'Previous month'}
            >
              <ChevronLeft size={14} />
            </button>
            <span className="px-3 sm:px-4 py-2 text-[11px] sm:text-[length:var(--text-xs)] font-mono font-medium tracking-wider text-[var(--color-text)] uppercase select-none grow text-center min-w-[130px] sm:min-w-[170px] whitespace-nowrap">
              {dateLabel}
            </span>
            <button
              type="button"
              onClick={onNext}
              className="px-3 py-2 min-h-[40px] min-w-[40px] flex items-center justify-center text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)] border-l border-[var(--color-border)] transition-colors"
              aria-label={viewMode === 'week' ? 'Next week' : 'Next month'}
            >
              <ChevronRight size={14} />
            </button>
          </div>

          <button
            type="button"
            onClick={onToday}
            className="px-3.5 py-2 min-h-[40px] text-[11px] sm:text-[length:var(--text-xs)] font-mono uppercase tracking-[0.04em] bg-[var(--color-surface-2)] border border-[var(--color-border-light)] text-[var(--color-text)] hover:bg-[var(--color-surface-3)] active:bg-[var(--color-surface)] transition-colors shrink-0"
          >
            TODAY
          </button>
        </div>

        {/* Right group: View Mode Switcher + SEARCH */}
        <div className="flex items-center gap-2 w-full md:w-auto justify-between md:justify-end">
          {/* View Mode Toggle: [ MONTH | WEEK | AGENDA ] */}
          <div className="flex items-center bg-[var(--color-surface)] border border-[var(--color-border)] divide-x divide-[var(--color-border)] flex-1 md:flex-initial justify-center">
            <button
              type="button"
              onClick={() => onViewModeChange('month')}
              className={`flex-1 md:flex-initial px-3 sm:px-3.5 py-2 min-h-[40px] text-[10.5px] sm:text-[length:var(--text-xs)] font-mono transition-colors text-center whitespace-nowrap ${
                viewMode === 'month'
                  ? 'badge-inverse font-bold'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-2)]'
              }`}
            >
              MONTH
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('week')}
              className={`flex-1 md:flex-initial px-3 sm:px-3.5 py-2 min-h-[40px] text-[10.5px] sm:text-[length:var(--text-xs)] font-mono transition-colors text-center whitespace-nowrap ${
                viewMode === 'week'
                  ? 'badge-inverse font-bold'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-2)]'
              }`}
            >
              WEEK
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange('agenda')}
              className={`flex-1 md:flex-initial px-3 sm:px-3.5 py-2 min-h-[40px] text-[10.5px] sm:text-[length:var(--text-xs)] font-mono transition-colors text-center whitespace-nowrap ${
                viewMode === 'agenda'
                  ? 'badge-inverse font-bold'
                  : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-2)]'
              }`}
            >
              AGENDA
            </button>
          </div>

          {/* Search Button */}
          {onSearchChange && (
            <button
              type="button"
              onClick={onToggleSearch}
              className={`px-3 py-2 min-h-[40px] min-w-[40px] text-[11px] sm:text-[length:var(--text-xs)] font-mono flex items-center justify-center gap-1.5 transition-colors border shrink-0 ${
                searchOpen || search
                  ? 'bg-[var(--color-surface-3)] border-[var(--color-amber)] text-[var(--color-amber)] font-bold'
                  : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)]'
              }`}
              aria-label={searchOpen ? 'Close search' : 'Search deadlines'}
              title="Search deadlines (Ctrl + K)"
            >
              <Search size={13} />
              <span className="hidden sm:inline">SEARCH</span>
              {search && (
                <span className="w-1.5 h-1.5 bg-[var(--color-amber)] ml-0.5" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Expandable Search Bar */}
      {onSearchChange && (searchOpen || search) && (
        <div className="flex items-center gap-2 animate-fade-in">
          <div className="relative flex-1 group">
            <Search
              size={14}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--color-text-dim)] group-focus-within:text-[var(--color-amber)] transition-colors"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search deadlines, subjects, or tags... (Ctrl + K / Esc)"
              className="w-full h-10 pl-9 pr-24 bg-[var(--color-surface)] border border-[var(--color-border)] text-[length:var(--text-xs)] sm:text-[length:var(--text-sm)] text-[var(--color-text)] placeholder:text-[var(--color-text-dim)] focus:outline-none focus:border-[var(--color-amber)] transition-colors tracking-[0.005em]"
            />
            {search ? (
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                <span className="text-[10px] font-mono text-[var(--color-amber)] bg-[var(--color-surface-2)] border border-[var(--color-border)] px-1.5 py-0.5">
                  {totalPosts} {totalPosts === 1 ? 'match' : 'matches'}
                </span>
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  className="p-1 min-h-[24px] min-w-[24px] flex items-center justify-center text-[var(--color-text-dim)] hover:text-[var(--color-text)] transition-colors"
                  aria-label="Clear search input"
                  title="Clear search"
                >
                  <X size={13} />
                </button>
              </div>
            ) : (
              <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none hidden sm:flex items-center gap-0.5 text-[10px] font-mono text-[var(--color-text-dim)] bg-[var(--color-surface-2)] border border-[var(--color-border)] px-1.5 py-0.5">
                <span>Ctrl</span>
                <span>K</span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              if (onToggleSearch) onToggleSearch();
            }}
            className="px-3 py-2 min-h-[40px] text-[10.5px] font-mono uppercase bg-[var(--color-surface-2)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-3)] transition-colors shrink-0"
            title="Close search"
          >
            Close
          </button>
        </div>
      )}

      {/* Filter Bar */}
      {subjectFilterMode === 'select' ? (
        <div
          className={`flex flex-col sm:flex-row sm:flex-wrap lg:flex-nowrap sm:items-center gap-2.5 sm:gap-3 bg-[var(--color-surface-2)]/40 border border-[var(--color-border)] px-3 py-2.5 ${
            statusChips ? 'justify-between' : 'justify-end'
          }`}
        >
          {statusChips}
          {!statusChips && (
            <span className="text-[10px] font-mono uppercase tracking-[0.06em] text-[var(--color-text-dim)] sm:mr-auto">
              Showing {totalPosts} upcoming {totalPosts === 1 ? 'deadline' : 'deadlines'}
            </span>
          )}
          {subjectSelectControl}
        </div>
      ) : (
        <>
          {statusChips}

          {/* Subject Filters (Touch scrollable with momentum) */}
          <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto touch-scroll py-1 -mx-3 px-3 sm:mx-0 sm:px-0">
            <span className="text-[10px] font-mono text-[var(--color-text-dim)] uppercase tracking-wider shrink-0 mr-1">
              Subject:
            </span>
            <button
              type="button"
              onClick={() => onSubjectChange(null)}
              className={`px-2.5 sm:px-3 py-1.5 min-h-[40px] sm:min-h-[34px] text-[11px] sm:text-[length:var(--text-xs)] font-medium whitespace-nowrap transition-colors active:scale-[0.98] ${
                !selectedSubject
                  ? 'badge-inverse font-semibold border border-[var(--color-text)]'
                  : 'bg-[var(--color-surface-2)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[var(--color-border-light)] hover:text-[var(--color-text)] active:bg-[var(--color-surface)]'
              }`}
            >
              All Subjects ({totalPosts})
            </button>
            {subjects.map((subject) => (
              <button
                type="button"
                key={subject.id}
                onClick={() => onSubjectChange(selectedSubject === subject.id ? null : subject.id)}
                className={`px-2.5 sm:px-3 py-1.5 min-h-[40px] sm:min-h-[34px] text-[11px] sm:text-[length:var(--text-xs)] whitespace-nowrap transition-colors active:scale-[0.98] ${
                  selectedSubject === subject.id
                    ? 'badge-inverse font-semibold border border-[var(--color-text)]'
                    : 'bg-[var(--color-surface-2)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[var(--color-border-light)] hover:text-[var(--color-text)] active:bg-[var(--color-surface)]'
                }`}
              >
                {subject.code || subject.name}
                <span className={`ml-1 ${selectedSubject === subject.id ? 'opacity-80 font-bold' : 'text-[var(--color-text-dim)]'}`}>
                  ({postCountBySubject[subject.id] || 0})
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
