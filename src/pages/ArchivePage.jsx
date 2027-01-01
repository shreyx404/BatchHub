import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Archive, FolderOpen, LayoutList, ArrowLeft, ChevronRight, SlidersHorizontal, X } from 'lucide-react';
import Header from '../components/layout/Header';
import Footer from '../components/layout/Footer';
import SearchBar from '../components/ui/SearchBar';
import ArchiveSortBar from '../components/ui/ArchiveSortBar';
import PostGrid from '../components/posts/PostGrid';
import LoadingState from '../components/ui/LoadingState';
import ErrorState from '../components/ui/ErrorState';
import EmptyState from '../components/ui/EmptyState';
import { useArchivePosts } from '../hooks/useArchivePosts';
import { useSubjects } from '../hooks/useSubjects';
import { useActiveSemester } from '../hooks/useActiveSemester';
import { CONTENT_TYPES, CONTENT_TYPE_LIST } from '../lib/constants';

export default function ArchivePage() {
  const [searchParams, setSearchParams] = useSearchParams();

  // Read initial values from URL params
  const initialType = searchParams.get('type') || null;
  const initialSubject = searchParams.get('subject') || null;
  const initialQuery = searchParams.get('q') || '';
  const initialSort = searchParams.get('sort') || 'newest';
  const initialView = searchParams.get('view') === 'subjects' ? 'subjects' : 'list';
  const initialSemParam = searchParams.get('sem');
  const initialSemester =
    initialSemParam && Number.isInteger(Number(initialSemParam)) ? Number(initialSemParam) : null;

  const [search, setSearch] = useState(initialQuery);
  const [debouncedSearch, setDebouncedSearch] = useState(initialQuery);
  const [selectedType, setSelectedType] = useState(initialType);
  const [selectedSubject, setSelectedSubject] = useState(initialSubject);
  const [selectedSemester, setSelectedSemester] = useState(initialSemester);
  const [sortBy, setSortBy] = useState(initialSort);
  const [viewMode, setViewMode] = useState(initialView);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const searchTimerRef = useRef(null);
  const filterButtonRef = useRef(null);

  useEffect(() => {
    document.title = 'Archive — BatchHub';
  }, []);

  useEffect(() => {
    return () => clearTimeout(searchTimerRef.current);
  }, []);

  // Sync state to URL (preserving all active archive filters including semester)
  const updateUrlParams = useCallback((type, subject, query, sort, view, sem) => {
    const params = new URLSearchParams();
    if (type) params.set('type', type);
    if (subject) params.set('subject', subject);
    if (query && query.trim()) params.set('q', query.trim());
    if (sort && sort !== 'newest') params.set('sort', sort);
    if (view === 'subjects') params.set('view', 'subjects');
    if (sem) params.set('sem', String(sem));
    setSearchParams(params, { replace: true });
  }, [setSearchParams]);

  const handleTypeChange = useCallback((newType) => {
    setSelectedType(newType);
    updateUrlParams(newType, selectedSubject, debouncedSearch, sortBy, viewMode, selectedSemester);
  }, [selectedSubject, debouncedSearch, sortBy, viewMode, selectedSemester, updateUrlParams]);

  const handleSubjectChange = useCallback((newSubject) => {
    setSelectedSubject(newSubject);
    updateUrlParams(selectedType, newSubject, debouncedSearch, sortBy, viewMode, selectedSemester);
  }, [selectedType, debouncedSearch, sortBy, viewMode, selectedSemester, updateUrlParams]);

  const handleSearch = useCallback((val) => {
    setSearch(val);
    clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => {
      setDebouncedSearch(val);
      updateUrlParams(selectedType, selectedSubject, val, sortBy, viewMode, selectedSemester);
    }, 150);
  }, [selectedType, selectedSubject, sortBy, viewMode, selectedSemester, updateUrlParams]);

  const handleSortChange = useCallback((newSort) => {
    setSortBy(newSort);
    updateUrlParams(selectedType, selectedSubject, debouncedSearch, newSort, viewMode, selectedSemester);
  }, [selectedType, selectedSubject, debouncedSearch, viewMode, selectedSemester, updateUrlParams]);

  const handleViewModeChange = useCallback((nextView) => {
    setViewMode(nextView);
    updateUrlParams(selectedType, selectedSubject, debouncedSearch, sortBy, nextView, selectedSemester);
  }, [selectedType, selectedSubject, debouncedSearch, sortBy, selectedSemester, updateUrlParams]);

  const handleSemesterChange = useCallback((sem) => {
    setSelectedSemester(sem);
    setSelectedSubject(null);
    updateUrlParams(selectedType, null, debouncedSearch, sortBy, viewMode, sem);
  }, [selectedType, debouncedSearch, sortBy, viewMode, updateUrlParams]);

  const handleResetFilters = useCallback(() => {
    setSelectedType(null);
    setSelectedSubject(null);
    setSelectedSemester(null);
    updateUrlParams(null, null, debouncedSearch, sortBy, viewMode, null);
  }, [debouncedSearch, sortBy, viewMode, updateUrlParams]);

  const handleResetAll = useCallback(() => {
    clearTimeout(searchTimerRef.current);
    setSearch('');
    setDebouncedSearch('');
    setSelectedType(null);
    setSelectedSubject(null);
    setSelectedSemester(null);
    updateUrlParams(null, null, '', sortBy, viewMode, null);
  }, [sortBy, viewMode, updateUrlParams]);

  const handlePanelKeyDown = useCallback((e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      setFiltersOpen(false);
      filterButtonRef.current?.focus();
    }
  }, []);

  const filters = useMemo(
    () => ({
      type: selectedType,
      subjectId: selectedSubject === '__general__' ? null : selectedSubject,
      search: debouncedSearch,
    }),
    [selectedType, selectedSubject, debouncedSearch]
  );

  const { posts, totalCount, loading, error, refetch } = useArchivePosts(filters, sortBy);
  const { subjects } = useSubjects();
  const { activeSemester } = useActiveSemester();

  // Discover all distinct semesters present across subjects (descending: newest first)
  const availableSemesters = useMemo(() => {
    const sems = new Set();
    for (const s of subjects || []) {
      if (Number.isInteger(Number(s.semester)) && Number(s.semester) >= 1) {
        sems.add(Number(s.semester));
      }
    }
    return Array.from(sems).sort((a, b) => b - a);
  }, [subjects]);

  // Filter subjects list by selected semester
  const semesterSubjects = useMemo(() => {
    if (!selectedSemester) return subjects;
    return subjects.filter((s) => Number(s.semester) === selectedSemester);
  }, [subjects, selectedSemester]);

  // Filter posts by selected semester (when a semester chip is selected) or General/Uncategorized
  const visiblePosts = useMemo(() => {
    if (selectedSubject === '__general__') {
      return posts.filter((p) => !p.subject_id);
    }
    if (!selectedSemester) return posts;
    const allowedIds = new Set(semesterSubjects.map((s) => s.id));
    return posts.filter((p) => p.subject_id && allowedIds.has(p.subject_id));
  }, [posts, selectedSubject, selectedSemester, semesterSubjects]);

  // Group archived posts by subject for subject-wise history view
  const subjectGroups = useMemo(() => {
    const groupsMap = new Map();
    const generalPosts = [];

    for (const post of visiblePosts) {
      if (post.subjects && post.subject_id) {
        if (!groupsMap.has(post.subject_id)) {
          groupsMap.set(post.subject_id, {
            subject: post.subjects,
            posts: [],
          });
        }
        groupsMap.get(post.subject_id).posts.push(post);
      } else {
        generalPosts.push(post);
      }
    }

    const groups = Array.from(groupsMap.values()).sort((a, b) =>
      (a.subject.name || '').localeCompare(b.subject.name || '')
    );

    if (generalPosts.length > 0 && !selectedSemester) {
      groups.push({
        subject: { id: '__general__', name: 'General / Uncategorized', code: 'GEN', color: 'var(--color-text-dim)' },
        posts: generalPosts,
      });
    }

    return groups;
  }, [visiblePosts, selectedSemester]);

  const showSubjectFolders = viewMode === 'subjects' && !selectedSubject && !debouncedSearch.trim();
  const showSemesterFilter = availableSemesters.length > 1 || selectedSemester !== null;

  const activeFilterChips = useMemo(() => {
    const chips = [];
    if (selectedSemester !== null) {
      chips.push({
        key: 'semester',
        label: `Sem ${selectedSemester}`,
        removeLabel: `Remove Semester ${selectedSemester} filter`,
        onRemove: () => handleSemesterChange(null),
      });
    }
    if (selectedType) {
      const typeLabel = CONTENT_TYPES[selectedType]?.label || selectedType;
      chips.push({
        key: 'type',
        label: typeLabel,
        removeLabel: `Remove ${typeLabel} filter`,
        onRemove: () => handleTypeChange(null),
      });
    }
    if (selectedSubject) {
      const matchedSubject = subjects.find((s) => s.id === selectedSubject);
      const subjectLabel =
        selectedSubject === '__general__'
          ? 'General'
          : matchedSubject?.code || matchedSubject?.name || 'Subject';
      chips.push({
        key: 'subject',
        label: subjectLabel,
        removeLabel: `Remove ${subjectLabel} filter`,
        onRemove: () => handleSubjectChange(null),
      });
    }
    return chips;
  }, [selectedSemester, selectedType, selectedSubject, subjects, handleSemesterChange, handleTypeChange, handleSubjectChange]);

  const activeFilterCount = activeFilterChips.length;
  const resultCount = selectedSemester || selectedSubject === '__general__' ? visiblePosts.length : totalCount;

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--color-bg)]">
      <Header />

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-5 py-4 sm:py-6">
        {/* ── Archive Hero — differentiated from home ── */}
        <div className="animate-fade-in pt-6 sm:pt-10 md:pt-12 pb-6 sm:pb-8">
          <div className="flex items-center gap-3 sm:gap-4 mb-3 sm:mb-4">
            <div className="w-10 h-10 sm:w-12 sm:h-12 bg-[var(--color-surface-2)] border border-[var(--color-border)] flex items-center justify-center">
              <Archive size={20} className="text-[var(--color-text-dim)]" />
            </div>
            <div>
              <h1 className="text-[2rem] xs:text-[2.5rem] sm:text-[3rem] md:text-[3.5rem] font-display font-semibold text-[var(--color-text-muted)] tracking-[-0.025em] leading-[1.05]">
                Archive
              </h1>
            </div>
          </div>
          {/* Thin rule */}
          <div className="w-12 sm:w-16 h-[1px] bg-[var(--color-border-light)] mb-3" />
          <p className="text-[var(--text-sm)] sm:text-[var(--text-base)] font-light text-[var(--color-text-dim)] tracking-[0.01em] leading-relaxed max-w-lg">
            Past events, expired deadlines, and completed assignments — preserved for reference.
          </p>
        </div>

        <div className="space-y-6 sm:space-y-8">
          {/* ── Compact Search & Utility Toolbar ── */}
          <div>
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 md:gap-3">
              <div className="w-full md:flex-1 md:max-w-md">
                <SearchBar value={search} onChange={handleSearch} placeholder="Search archived posts..." />
              </div>

              <div className="flex items-center justify-between md:justify-end gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    ref={filterButtonRef}
                    type="button"
                    onClick={() => setFiltersOpen((prev) => !prev)}
                    aria-expanded={filtersOpen}
                    aria-controls="archive-filters-panel"
                    className={`h-10 px-3 flex items-center gap-1.5 border text-[11px] font-mono uppercase tracking-[0.04em] transition-colors shrink-0 whitespace-nowrap active:scale-[0.98] ${
                      filtersOpen || activeFilterCount > 0
                        ? 'border-[var(--color-text-dim)] bg-[var(--color-surface-2)] text-[var(--color-text)]'
                        : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:border-[var(--color-text-dim)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    <SlidersHorizontal size={13} aria-hidden="true" />
                    <span>Filters</span>
                    {activeFilterCount > 0 && (
                      <span className="min-w-[18px] h-[18px] px-1 inline-flex items-center justify-center bg-[var(--color-amber)] text-[var(--color-bg)] text-[10px] font-semibold leading-none">
                        {activeFilterCount}
                      </span>
                    )}
                  </button>

                  {!showSubjectFolders && (
                    <ArchiveSortBar sortBy={sortBy} onSortChange={handleSortChange} />
                  )}
                </div>

                {/* View Mode Switcher: icon-only on mobile, labeled on sm+ */}
                <div
                  role="group"
                  aria-label="Archive view mode"
                  className="h-10 flex items-center border border-[var(--color-border)] bg-[var(--color-surface)] divide-x divide-[var(--color-border)] shrink-0"
                >
                  <button
                    type="button"
                    onClick={() => handleViewModeChange('list')}
                    aria-pressed={viewMode === 'list'}
                    aria-label="Timeline view"
                    title="Timeline view"
                    className={`h-full w-10 sm:w-auto sm:px-3 flex items-center justify-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.04em] transition-colors whitespace-nowrap ${
                      viewMode === 'list'
                        ? 'bg-[var(--color-surface-3)] text-[var(--color-text)] font-medium shadow-[inset_0_-2px_0_var(--color-amber)]'
                        : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-2)]'
                    }`}
                  >
                    <LayoutList size={14} aria-hidden="true" />
                    <span className="hidden sm:inline">Timeline</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleViewModeChange('subjects')}
                    aria-pressed={viewMode === 'subjects'}
                    aria-label="By Subject view"
                    title="By Subject view"
                    className={`h-full w-10 sm:w-auto sm:px-3 flex items-center justify-center gap-1.5 text-[11px] font-mono uppercase tracking-[0.04em] transition-colors whitespace-nowrap ${
                      viewMode === 'subjects'
                        ? 'bg-[var(--color-surface-3)] text-[var(--color-text)] font-medium shadow-[inset_0_-2px_0_var(--color-amber)]'
                        : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-2)]'
                    }`}
                  >
                    <FolderOpen size={14} aria-hidden="true" />
                    <span className="hidden sm:inline">By Subject</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Active Filter Summary Strip — shown only when filters are active */}
            {activeFilterChips.length > 0 && !filtersOpen && (
              <div className="mt-2.5 flex items-center gap-1.5 flex-wrap">
                {activeFilterChips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    onClick={chip.onRemove}
                    aria-label={chip.removeLabel}
                    className="min-h-[34px] sm:min-h-[28px] px-2.5 inline-flex items-center gap-1.5 border border-[var(--color-text-dim)] bg-[var(--color-surface-2)] text-[10.5px] font-mono uppercase tracking-[0.04em] text-[var(--color-text)] hover:border-[var(--color-amber)] transition-colors"
                  >
                    <span>{chip.label}</span>
                    <X size={11} aria-hidden="true" className="text-[var(--color-text-muted)]" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="min-h-[34px] sm:min-h-[28px] px-2 text-[10.5px] font-mono uppercase tracking-[0.04em] text-[var(--color-text-muted)] hover:text-[var(--color-amber)] transition-colors underline underline-offset-4 decoration-[var(--color-border-light)] hover:decoration-[var(--color-amber)]"
                >
                  Clear all
                </button>
              </div>
            )}

            {/* Collapsible Filters Panel */}
            {filtersOpen && (
              <div
                id="archive-filters-panel"
                role="region"
                aria-label="Archive filters"
                onKeyDown={handlePanelKeyDown}
                className="mt-2.5 p-4 border border-[var(--color-border)] bg-[var(--color-surface-2)] space-y-4 animate-fade-in"
              >
                {/* Type filter group */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-[0.08em] text-[var(--color-text-muted)]">
                      Type
                    </span>
                    {activeFilterCount > 0 && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="text-[10px] font-mono uppercase tracking-[0.06em] text-[var(--color-text-muted)] hover:text-[var(--color-amber)] transition-colors underline underline-offset-4 decoration-[var(--color-border-light)] hover:decoration-[var(--color-amber)]"
                      >
                        Reset all
                      </button>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <ArchiveFilterChip
                      label="All"
                      active={!selectedType}
                      onClick={() => handleTypeChange(null)}
                    />
                    {CONTENT_TYPE_LIST.map(({ value, label, icon: Icon }) => (
                      <ArchiveFilterChip
                        key={value}
                        label={label}
                        icon={Icon}
                        active={selectedType === value}
                        onClick={() => handleTypeChange(selectedType === value ? null : value)}
                      />
                    ))}
                  </div>
                </div>

                {/* Subject filter group */}
                {semesterSubjects.length > 0 && (
                  <div className="space-y-2 pt-3 border-t border-[var(--color-border)]">
                    <span className="block text-[10px] font-mono uppercase tracking-[0.08em] text-[var(--color-text-muted)]">
                      Subject
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <ArchiveFilterChip
                        label="All Subjects"
                        active={!selectedSubject}
                        onClick={() => handleSubjectChange(null)}
                      />
                      {semesterSubjects.map((subject) => (
                        <ArchiveFilterChip
                          key={subject.id}
                          label={subject.code || subject.name}
                          title={subject.name}
                          active={selectedSubject === subject.id}
                          onClick={() =>
                            handleSubjectChange(selectedSubject === subject.id ? null : subject.id)
                          }
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Semester filter group — only shown when multiple semesters exist (or one is selected via URL) */}
                {showSemesterFilter && (
                  <div className="space-y-2 pt-3 border-t border-[var(--color-border)]">
                    <span className="block text-[10px] font-mono uppercase tracking-[0.08em] text-[var(--color-text-muted)]">
                      Semester
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <ArchiveFilterChip
                        label="All Semesters"
                        active={selectedSemester === null}
                        onClick={() => handleSemesterChange(null)}
                      />
                      {availableSemesters.map((sem) => (
                        <ArchiveFilterChip
                          key={sem}
                          label={`Sem ${sem}${activeSemester === sem ? ' · Current' : ''}`}
                          active={selectedSemester === sem}
                          onClick={() => handleSemesterChange(selectedSemester === sem ? null : sem)}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Collapse footer */}
                <div className="flex items-center justify-between pt-3 border-t border-[var(--color-border)]">
                  <span className="text-[10px] font-mono uppercase tracking-[0.06em] text-[var(--color-text-muted)]">
                    {loading ? 'Updating…' : `${showSubjectFolders ? subjectGroups.length : resultCount} ${showSubjectFolders ? (subjectGroups.length === 1 ? 'subject' : 'subjects') : 'archived'}`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setFiltersOpen(false);
                      filterButtonRef.current?.focus();
                    }}
                    className="h-9 sm:h-8 px-3 border border-[var(--color-text-dim)] bg-[var(--color-surface)] hover:border-[var(--color-amber)] text-[10.5px] font-mono uppercase tracking-[0.06em] text-[var(--color-text)] transition-colors"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ── Breadcrumb when drilled into a subject in By Subject mode ── */}
          {viewMode === 'subjects' && selectedSubject && (
            <button
              type="button"
              onClick={() => handleSubjectChange(null)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-amber)] hover:underline"
            >
              <ArrowLeft size={13} />
              Back to all subject archives
            </button>
          )}

          {/* ── Results Header ── */}
          <div className="section-divider">
            <span>
              {showSubjectFolders
                ? `Subject Archives · ${subjectGroups.length}`
                : loading
                  ? 'Archived Results'
                  : `Archived Results · ${resultCount}`}
            </span>
          </div>

          {/* ── Content ── */}
          {error ? (
            <ErrorState message={error} onRetry={refetch} />
          ) : loading ? (
            <LoadingState />
          ) : visiblePosts.length === 0 ? (
            <EmptyState
              icon={Archive}
              title="No archived posts"
              description="There are no archived events matching your filters. Try broadening your search."
              action={
                (selectedType || selectedSubject || selectedSemester !== null || debouncedSearch.trim()) ? (
                  <button
                    type="button"
                    onClick={handleResetAll}
                    className="px-4 py-2 min-h-[40px] border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-light)] text-[var(--text-xs)] font-mono uppercase tracking-[0.06em] text-[var(--color-text)] transition-colors"
                  >
                    Reset filters
                  </button>
                ) : null
              }
            />
          ) : showSubjectFolders ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {subjectGroups.map(({ subject, posts: groupPosts }) => (
                <button
                  key={subject.id}
                  type="button"
                  onClick={() => handleSubjectChange(subject.id)}
                  className="text-left p-5 bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[var(--color-amber)] hover:bg-[var(--color-surface-2)] transition-all group flex flex-col justify-between gap-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2.5 h-2.5 shrink-0 rotate-45"
                        style={{ background: subject.color || 'var(--color-text-dim)' }}
                      />
                      {subject.code && (
                        <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 border border-[var(--color-border)] text-[var(--color-text-dim)]">
                          {subject.code}
                        </span>
                      )}
                    </div>
                    <FolderOpen
                      size={18}
                      className="text-[var(--color-text-dim)] group-hover:text-[var(--color-amber)] transition-colors shrink-0"
                    />
                  </div>

                  <div>
                    <h2 className="font-display text-lg font-medium text-[var(--color-text)] group-hover:text-[var(--color-amber)] transition-colors">
                      {subject.name}
                    </h2>
                    <p className="text-xs text-[var(--color-text-dim)] mt-1">
                      {groupPosts.length} archived item{groupPosts.length === 1 ? '' : 's'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-[var(--color-border)]/60 text-xs text-[var(--color-text-muted)] group-hover:text-[var(--color-text)]">
                    <span>View history</span>
                    <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <div className="opacity-90">
              <PostGrid posts={visiblePosts} loading={false} />
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}

function ArchiveFilterChip({ label, icon: Icon, active, onClick, title }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={title}
      className={`min-h-[36px] sm:min-h-[30px] px-2.5 py-1 inline-flex items-center gap-1.5 border text-[10.5px] font-mono uppercase tracking-[0.04em] transition-colors whitespace-nowrap active:scale-[0.98] ${
        active
          ? 'badge-inverse border-[var(--color-text)] font-semibold'
          : 'bg-[var(--color-surface)] border-[var(--color-border)] text-[var(--color-text-muted)] hover:border-[var(--color-text-dim)] hover:text-[var(--color-text)]'
      }`}
    >
      {Icon && <Icon size={12} aria-hidden="true" className="shrink-0" />}
      <span>{label}</span>
    </button>
  );
}
