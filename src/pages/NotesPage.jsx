import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BookMarked, ArrowLeft } from 'lucide-react';
import Header from '../components/layout/Header';
import Footer from '../components/layout/Footer';
import SearchBar from '../components/ui/SearchBar';
import NoteCard from '../components/notes/NoteCard';
import FolderCard from '../components/notes/FolderCard';
import LoadingState from '../components/ui/LoadingState';
import ErrorState from '../components/ui/ErrorState';
import EmptyState from '../components/ui/EmptyState';
import { useNotes } from '../hooks/useNotes';
import { useSubjects } from '../hooks/useSubjects';
import { useActiveSemester } from '../hooks/useActiveSemester';

export default function NotesPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const initialSubject = searchParams.get('subject') || null;
  const initialQuery = searchParams.get('q') || '';

  const [search, setSearch] = useState(initialQuery);
  const [debouncedSearch, setDebouncedSearch] = useState(initialQuery);
  const [selectedSubject, setSelectedSubject] = useState(initialSubject);

  const searchTimerRef = useRef(null);

  useEffect(() => {
    document.title = 'Notes — BatchHub';
  }, []);

  const updateUrlParams = useCallback((subject, query) => {
    const params = new URLSearchParams();
    if (subject) params.set('subject', subject);
    if (query && query.trim()) params.set('q', query.trim());
    setSearchParams(params, { replace: true });
  }, [setSearchParams]);

  const handleSubjectChange = useCallback((newSubject) => {
    setSelectedSubject(newSubject);
    updateUrlParams(newSubject, debouncedSearch);
  }, [debouncedSearch, updateUrlParams]);

  const handleSearch = useCallback((val) => {
    setSearch(val);
    clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(() => {
      setDebouncedSearch(val);
      updateUrlParams(selectedSubject, val);
    }, 150);
  }, [selectedSubject, updateUrlParams]);

  const filters = useMemo(
    () => ({ search: debouncedSearch, subjectId: selectedSubject }),
    [debouncedSearch, selectedSubject]
  );

  const { notes, loading, error, refetch } = useNotes(filters);
  const { notes: allNotes } = useNotes({});
  const { subjects, loading: subjectsLoading } = useSubjects();
  const { activeSemester } = useActiveSemester();

  const initialSemParam = searchParams.get('sem');
  const [selectedSemester, setSelectedSemester] = useState(
    initialSemParam && Number.isInteger(Number(initialSemParam)) ? Number(initialSemParam) : null
  );
  const [semesterInitialized, setSemesterInitialized] = useState(Boolean(initialSemParam));

  // Discover distinct semesters present on subjects (descending: newest first)
  const availableSemesters = useMemo(() => {
    const sems = new Set();
    for (const s of subjects || []) {
      if (Number.isInteger(Number(s.semester)) && Number(s.semester) >= 1) {
        sems.add(Number(s.semester));
      }
    }
    return Array.from(sems).sort((a, b) => b - a);
  }, [subjects]);

  // Default Notes folder view to activeSemester once loaded if that semester has subjects
  useEffect(() => {
    if (semesterInitialized || !activeSemester || availableSemesters.length === 0) return;
    if (availableSemesters.includes(activeSemester)) {
      setSelectedSemester(activeSemester);
    }
    setSemesterInitialized(true);
  }, [activeSemester, availableSemesters, semesterInitialized]);

  const visibleSubjects = useMemo(() => {
    if (!selectedSemester) return subjects;
    return subjects.filter((s) => Number(s.semester) === selectedSemester);
  }, [subjects, selectedSemester]);

  const handleSemesterChange = useCallback((sem) => {
    setSelectedSemester(sem);
    setSelectedSubject(null);
    const params = new URLSearchParams(searchParams);
    if (sem) params.set('sem', String(sem));
    else params.delete('sem');
    params.delete('subject');
    setSearchParams(params, { replace: true });
  }, [searchParams, setSearchParams]);

  const noteCountBySubject = useMemo(() => {
    const counts = {};
    for (const n of allNotes || []) {
      if (n.subject_id) {
        counts[n.subject_id] = (counts[n.subject_id] || 0) + 1;
      }
    }
    return counts;
  }, [allNotes]);

  const isGlobalSearch = Boolean(debouncedSearch);
  const isSubjectView = Boolean(selectedSubject) && !isGlobalSearch;
  const isFolderView = !selectedSubject && !isGlobalSearch;

  const activeSubjectData = useMemo(() => {
    return subjects.find(s => s.id === selectedSubject);
  }, [subjects, selectedSubject]);

  const sortedNotes = useMemo(() => {
    if (!notes) return [];
    if (isSubjectView) {
      return [...notes].sort((a, b) =>
        (a.title || '').localeCompare(b.title || '', undefined, { numeric: true, sensitivity: 'base' })
      );
    }
    return notes;
  }, [notes, isSubjectView]);

  return (
    <div className="min-h-dvh flex flex-col bg-[var(--color-bg)]">
      <Header />

      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-5 py-4 sm:py-6">
        {/* ── Hero Section ── */}
        <div className="animate-fade-in grain-overlay pt-8 sm:pt-12 md:pt-16 pb-6 sm:pb-8 md:pb-10 relative">
          <div className="relative z-10">
            <h1 className="text-[3rem] xs:text-[3.5rem] sm:text-[4.5rem] md:text-[var(--text-6xl)] font-display font-semibold text-[var(--color-text)] tracking-[-0.03em] leading-[1.02]">
              Notes
            </h1>
            {/* Thin rule separator */}
            <div className="w-16 sm:w-24 h-[1px] bg-[var(--color-amber)] mt-4 sm:mt-5 mb-3 sm:mb-4" />
            <p className="text-[var(--text-sm)] sm:text-[var(--text-base)] font-light text-[var(--color-text-muted)] tracking-[0.02em] leading-relaxed uppercase" style={{ fontVariant: 'all-small-caps' }}>
              Curated study notes for every subject — open, read, ace.
            </p>
          </div>
        </div>

        <div className="space-y-8 sm:space-y-10 md:space-y-12">
          {/* ── Search & Semester Filter ── */}
          <div className="space-y-3 sm:space-y-4">
            <div className="w-full sm:max-w-md">
              <SearchBar value={search} onChange={handleSearch} placeholder="Search across all notes..." />
            </div>

            {isFolderView && availableSemesters.length > 0 && (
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
          </div>

          {/* ── Content Area ── */}
          {error && !isFolderView ? (
            <ErrorState message={error} onRetry={refetch} />
          ) : (
            <div>
              {isFolderView && (
                <>
                  <div className="section-divider mb-5 sm:mb-6">
                    <span>
                      {selectedSemester ? `Semester ${selectedSemester}` : 'Subjects'} · {visibleSubjects.length} {visibleSubjects.length === 1 ? 'Folder' : 'Folders'}
                    </span>
                  </div>
                  {subjectsLoading ? (
                    <LoadingState />
                  ) : visibleSubjects.length === 0 ? (
                    <EmptyState
                      icon={BookMarked}
                      title="No subjects found"
                      description={
                        selectedSemester
                          ? `No subjects assigned to Semester ${selectedSemester} yet.`
                          : 'Add subjects in the admin dashboard to see folders here.'
                      }
                    />
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-4">
                      {visibleSubjects.map((subject) => (
                        <FolderCard
                          key={subject.id}
                          subject={subject}
                          noteCount={noteCountBySubject[subject.id]}
                          onClick={() => handleSubjectChange(subject.id)}
                        />
                      ))}
                    </div>
                  )}
                </>
              )}

              {isSubjectView && (
                <>
                  <div className="flex items-center gap-4 mb-5 sm:mb-6">
                    <button 
                      onClick={() => handleSubjectChange(null)}
                      className="p-2 border border-[var(--color-border)] hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)] transition-colors text-[var(--color-text)] flex items-center justify-center min-h-[40px] min-w-[40px]"
                      title="Back to all folders"
                      aria-label="Back to all folders"
                    >
                      <ArrowLeft size={16} />
                    </button>
                    <div className="section-divider flex-1 !mb-0">
                      <span>{activeSubjectData ? activeSubjectData.name : 'Notes'} · {sortedNotes.length}</span>
                    </div>
                  </div>

                  {loading ? (
                    <LoadingState />
                  ) : sortedNotes.length === 0 ? (
                     <EmptyState
                      icon={BookMarked}
                      title="Folder is empty"
                      description="No notes found in this folder."
                    />
                  ) : (
                    <div className="space-y-0">
                      {sortedNotes.map((note) => (
                        <NoteCard key={note.id} note={note} />
                      ))}
                    </div>
                  )}
                </>
              )}

              {isGlobalSearch && (
                <>
                  <div className="section-divider mb-5 sm:mb-6">
                    <span>Search Results · {notes.length}</span>
                  </div>
                  {loading ? (
                    <LoadingState />
                  ) : notes.length === 0 ? (
                     <EmptyState
                      icon={BookMarked}
                      title="No notes found"
                      description={`No results for "${debouncedSearch}".`}
                    />
                  ) : (
                    <div className="space-y-0">
                      {notes.map((note) => (
                        <NoteCard key={note.id} note={note} />
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </main>

      <Footer />
    </div>
  );
}
