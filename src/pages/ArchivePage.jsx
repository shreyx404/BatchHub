import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Archive, FolderOpen, LayoutList, ArrowLeft, ChevronRight } from 'lucide-react';
import Header from '../components/layout/Header';
import Footer from '../components/layout/Footer';
import SearchBar from '../components/ui/SearchBar';
import FilterBar from '../components/ui/FilterBar';
import ArchiveSortBar from '../components/ui/ArchiveSortBar';
import PostGrid from '../components/posts/PostGrid';
import LoadingState from '../components/ui/LoadingState';
import ErrorState from '../components/ui/ErrorState';
import EmptyState from '../components/ui/EmptyState';
import { useArchivePosts } from '../hooks/useArchivePosts';
import { useSubjects } from '../hooks/useSubjects';
import { useActiveSemester } from '../hooks/useActiveSemester';

export default function ArchivePage() {
  const [searchParams, setSearchParams] = useSearchParams();

  // Read initial values from URL params
  const initialType = searchParams.get('type') || null;
  const initialSubject = searchParams.get('subject') || null;
  const initialQuery = searchParams.get('q') || '';
  const initialSort = searchParams.get('sort') || 'newest';
  const initialView = searchParams.get('view') === 'subjects' ? 'subjects' : 'list';

  const [search, setSearch] = useState(initialQuery);
  const [debouncedSearch, setDebouncedSearch] = useState(initialQuery);
  const [selectedType, setSelectedType] = useState(initialType);
  const [selectedSubject, setSelectedSubject] = useState(initialSubject);
  const [sortBy, setSortBy] = useState(initialSort);
  const [viewMode, setViewMode] = useState(initialView);

  const searchTimerRef = useRef(null);

  useEffect(() => {
    document.title = 'Archive — BatchHub';
  }, []);

  // Sync state to URL
  const updateUrlParams = useCallback((type, subject, query, sort, view) => {
    const params = new URLSearchParams();
    if (type) params.set('type', type);
    if (subject) params.set('subject', subject);
    if (query && query.trim()) params.set('q', query.trim());
    if (sort && sort !== 'newest') params.set('sort', sort);
    if (view === 'subjects') params.set('view', 'subjects');
    setSearchParams(params, { replace: true });
  }, [setSearchParams]);

  const handleTypeChange = useCallback((newType) => {
    setSelectedType(newType);
    updateUrlParams(newType, selectedSubject, debouncedSearch, sortBy, viewMode);
  }, [selectedSubject, debouncedSearch, sortBy, viewMode, updateUrlParams]);

  const handleSubjectChange = useCallback((newSubject) => {
    setSelectedSubject(newSubject);
    updateUrlParams(selectedType, newSubject, debouncedSearch, sortBy, viewMode);
  }, [selectedType, debouncedSearch, sortBy, viewMode, updateUrlParams]);

  const handleSearch = useCallback((val) => {
    setSearch(val);
    clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => {
      setDebouncedSearch(val);
      updateUrlParams(selectedType, selectedSubject, val, sortBy, viewMode);
    }, 150);
  }, [selectedType, selectedSubject, sortBy, viewMode, updateUrlParams]);

  const handleSortChange = useCallback((newSort) => {
    setSortBy(newSort);
    updateUrlParams(selectedType, selectedSubject, debouncedSearch, newSort, viewMode);
  }, [selectedType, selectedSubject, debouncedSearch, viewMode, updateUrlParams]);

  const handleViewModeChange = useCallback((nextView) => {
    setViewMode(nextView);
    updateUrlParams(selectedType, selectedSubject, debouncedSearch, sortBy, nextView);
  }, [selectedType, selectedSubject, debouncedSearch, sortBy, updateUrlParams]);

  const filters = useMemo(
    () => ({ type: selectedType, subjectId: selectedSubject, search: debouncedSearch }),
    [selectedType, selectedSubject, debouncedSearch]
  );

  const { posts, totalCount, loading, error, refetch } = useArchivePosts(filters, sortBy);
  const { subjects } = useSubjects();
  const { activeSemester } = useActiveSemester();

  const initialSemParam = searchParams.get('sem');
  const [selectedSemester, setSelectedSemester] = useState(
    initialSemParam && Number.isInteger(Number(initialSemParam)) ? Number(initialSemParam) : null
  );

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

  // Filter subjects dropdown by selected semester
  const semesterSubjects = useMemo(() => {
    if (!selectedSemester) return subjects;
    return subjects.filter((s) => Number(s.semester) === selectedSemester);
  }, [subjects, selectedSemester]);

  // Filter posts by selected semester (when a semester chip is selected)
  const visiblePosts = useMemo(() => {
    if (!selectedSemester) return posts;
    const allowedIds = new Set(semesterSubjects.map((s) => s.id));
    return posts.filter((p) => p.subject_id && allowedIds.has(p.subject_id));
  }, [posts, selectedSemester, semesterSubjects]);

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

  const handleSemesterChange = useCallback((sem) => {
    setSelectedSemester(sem);
    setSelectedSubject(null);
    const params = new URLSearchParams(searchParams);
    if (sem) params.set('sem', String(sem));
    else params.delete('sem');
    params.delete('subject');
    setSearchParams(params, { replace: true });
  }, [searchParams, setSearchParams]);

  const showSubjectFolders = viewMode === 'subjects' && !selectedSubject && !debouncedSearch.trim();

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

        <div className="space-y-6 sm:space-y-8 md:space-y-10">
          {/* ── Search & Filters ── */}
          <div className="space-y-3 sm:space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="w-full sm:max-w-md">
                <SearchBar value={search} onChange={handleSearch} placeholder="Search archived posts..." />
              </div>

              {/* View Mode Switcher: All vs By Subject */}
              <div className="flex items-center border border-[var(--color-border)] bg-[var(--color-surface)] self-start sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={() => handleViewModeChange('list')}
                  className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors min-h-[36px] ${
                    viewMode === 'list'
                      ? 'badge-inverse font-semibold'
                      : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  <LayoutList size={13} />
                  Timeline
                </button>
                <button
                  type="button"
                  onClick={() => handleViewModeChange('subjects')}
                  className={`flex items-center gap-1.5 px-3 py-2 text-xs font-medium transition-colors min-h-[36px] ${
                    viewMode === 'subjects'
                      ? 'badge-inverse font-semibold'
                      : 'text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  <FolderOpen size={13} />
                  By Subject
                </button>
              </div>
            </div>

            {availableSemesters.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-hide pb-0.5">
                <button
                  type="button"
                  onClick={() => handleSemesterChange(null)}
                  className={`px-3 py-1.5 min-h-[34px] text-[10px] font-mono uppercase tracking-[0.06em] border transition-colors shrink-0 ${
                    selectedSemester === null
                      ? 'badge-inverse font-semibold border-[var(--color-text)]'
                      : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                  }`}
                >
                  All Semesters
                </button>
                {availableSemesters.map((sem) => (
                  <button
                    key={sem}
                    type="button"
                    onClick={() => handleSemesterChange(sem)}
                    className={`px-3 py-1.5 min-h-[34px] text-[10px] font-mono uppercase tracking-[0.06em] border transition-colors shrink-0 ${
                      selectedSemester === sem
                        ? 'badge-inverse font-semibold border-[var(--color-text)]'
                        : 'border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
                    }`}
                  >
                    Sem {sem}
                    {activeSemester === sem ? ' · Current' : ''}
                  </button>
                ))}
              </div>
            )}

            <FilterBar
              selectedType={selectedType}
              onTypeChange={handleTypeChange}
              selectedSubject={selectedSubject}
              onSubjectChange={handleSubjectChange}
              subjects={semesterSubjects}
            />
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

          {/* ── Sort & Results ── */}
          <div>
            {!showSubjectFolders && (
              <ArchiveSortBar
                sortBy={sortBy}
                onSortChange={handleSortChange}
                totalCount={selectedSemester ? visiblePosts.length : totalCount}
                loading={loading}
              />
            )}

            <div className={`section-divider ${!showSubjectFolders ? 'mt-4 sm:mt-5' : ''} mb-5 sm:mb-6`}>
              <span>
                {showSubjectFolders
                  ? `Subject Archives · ${subjectGroups.length}`
                  : 'Archived Results'}
              </span>
            </div>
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
                (selectedType || selectedSubject || debouncedSearch.trim()) ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setDebouncedSearch('');
                      setSelectedType(null);
                      setSelectedSubject(null);
                      updateUrlParams(null, null, '', sortBy, viewMode);
                    }}
                    className="px-4 py-2 min-h-[40px] border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-light)] text-[var(--text-xs)] font-mono uppercase tracking-[0.06em] text-[var(--color-text)] transition-colors"
                  >
                    Reset filters
                  </button>
                ) : null
              }
            />
          ) : showSubjectFolders ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {subjectGroups.map(({ subject, posts: groupPosts }) => {
                const isGeneral = subject.id === '__general__';
                return (
                  <button
                    key={subject.id}
                    type="button"
                    disabled={isGeneral}
                    onClick={() => {
                      if (!isGeneral) handleSubjectChange(subject.id);
                    }}
                    className={`text-left p-5 bg-[var(--color-surface)] border border-[var(--color-border)] transition-all group flex flex-col justify-between gap-4 ${
                      isGeneral
                        ? 'opacity-80 cursor-default'
                        : 'hover:border-[var(--color-amber)] hover:bg-[var(--color-surface-2)]'
                    }`}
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
                      <h3 className="font-display text-lg font-medium text-[var(--color-text)] group-hover:text-[var(--color-amber)] transition-colors">
                        {subject.name}
                      </h3>
                      <p className="text-xs text-[var(--color-text-dim)] mt-1">
                        {groupPosts.length} archived item{groupPosts.length === 1 ? '' : 's'}
                      </p>
                    </div>

                    {!isGeneral && (
                      <div className="flex items-center justify-between pt-3 border-t border-[var(--color-border)]/60 text-xs text-[var(--color-text-muted)] group-hover:text-[var(--color-text)]">
                        <span>View history</span>
                        <ChevronRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
                      </div>
                    )}
                  </button>
                );
              })}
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
