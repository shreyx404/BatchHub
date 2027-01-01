import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Edit2, Trash2, Archive, ArchiveRestore, Eye, ArrowUpDown, Calendar, Clock, Pin, CheckSquare, Square, X, Download, FileText, Search } from 'lucide-react';
import { format } from 'date-fns';
import toast from 'react-hot-toast';
import Badge from '../ui/Badge';
import { LoadingSpinner } from '../ui/LoadingState';
import EmptyState from '../ui/EmptyState';
import Modal from '../ui/Modal';
import SubjectSelectOptions from './SubjectSelectOptions';
import { useSubjects } from '../../hooks/useSubjects';
import { useActiveSemester } from '../../hooks/useActiveSemester';
import { fetchAllPosts, peekAllPosts, updatePost, deletePost, bulkUpdatePosts, bulkDeletePosts } from '../../lib/api';
import { exportPostsToCSV, exportPostsToPDF } from '../../lib/exportPosts';
import { setCachedPost } from '../../lib/cache';
import { normalizeSemester, getSubjectSemesters } from '../../lib/semesters';
import { POST_STATUSES, CONTENT_TYPE_LIST } from '../../lib/constants';

const SORT_OPTIONS = [
  { key: 'due_date', label: 'Due Date', icon: Calendar },
  { key: 'created_at', label: 'Created Date', icon: Clock },
];

export default function PostTable() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { subjects } = useSubjects();
  const { activeSemester } = useActiveSemester();
  const [posts, setPosts] = useState(() => peekAllPosts() || []);
  const [loading, setLoading] = useState(() => !peekAllPosts());
  const statusParam = searchParams.get('status');
  const [statusFilter, setStatusFilter] = useState(statusParam || 'published');
  const [searchQuery, setSearchQuery] = useState('');
  const [semesterFilter, setSemesterFilter] = useState('all'); // 'all' | 'unassigned' | '<number>'
  const [subjectFilter, setSubjectFilter] = useState(''); // '' | 'unassigned' | '<subjectId>'
  const [typeFilter, setTypeFilter] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkActionModal, setBulkActionModal] = useState(null); // 'archive' | 'delete' | null
  const [bulkBusy, setBulkBusy] = useState(false);
  const [sortBy, setSortBy] = useState('due_date');
  const [sortDirection, setSortDirection] = useState('asc');

  useEffect(() => {
    if (statusParam && ['all', 'published', 'draft', 'archived'].includes(statusParam)) {
      setStatusFilter(statusParam);
    } else if (!statusParam) {
      setStatusFilter('published');
    }
  }, [statusParam]);

  const handleStatusFilterChange = (status) => {
    setStatusFilter(status);
    if (status === 'published') {
      setSearchParams({});
    } else {
      setSearchParams({ status });
    }
  };

  useEffect(() => {
    let cancelled = false;
    const cached = peekAllPosts();
    if (cached) {
      setPosts(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }

    fetchAllPosts()
      .then((data) => {
        if (!cancelled) setPosts(data || []);
      })
      .catch((err) => {
        console.error('Error loading posts:', err);
        if (!cancelled && !cached) toast.error(err.message || 'Failed to load posts');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const statusCounts = useMemo(() => {
    const counts = { all: posts.length, published: 0, draft: 0, archived: 0 };
    for (const p of posts) {
      if (p.status in counts) counts[p.status]++;
    }
    return counts;
  }, [posts]);

  const availableSemesters = useMemo(() => {
    const sems = getSubjectSemesters(subjects);
    if (activeSemester && !sems.includes(activeSemester)) sems.unshift(activeSemester);
    return [...new Set(sems)].sort((a, b) => b - a);
  }, [subjects, activeSemester]);

  const subjectById = useMemo(() => new Map(subjects.map((s) => [s.id, s])), [subjects]);

  const filteredDropdownSubjects = useMemo(() => {
    if (semesterFilter === 'all') return subjects;
    if (semesterFilter === 'unassigned') return subjects.filter((s) => normalizeSemester(s.semester) === null);
    const targetSem = Number(semesterFilter);
    return subjects.filter((s) => normalizeSemester(s.semester) === targetSem);
  }, [subjects, semesterFilter]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || semesterFilter !== 'all' || subjectFilter || typeFilter
  );

  const handleSemesterFilterChange = (val) => {
    setSemesterFilter(val);
    if (subjectFilter && subjectFilter !== 'unassigned' && val !== 'all') {
      const subj = subjectById.get(subjectFilter);
      const subjSem = normalizeSemester(subj?.semester);
      if (val === 'unassigned' ? subjSem !== null : subjSem !== Number(val)) {
        setSubjectFilter('');
      }
    }
  };

  const clearFilters = () => {
    setSearchQuery('');
    setSemesterFilter('all');
    setSubjectFilter('');
    setTypeFilter('');
  };

  const sortedPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = posts.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (typeFilter && p.type !== typeFilter) return false;

      if (subjectFilter === 'unassigned') {
        if (p.subject_id) return false;
      } else if (subjectFilter && p.subject_id !== subjectFilter) {
        return false;
      }

      if (semesterFilter !== 'all') {
        const subj = p.subjects || (p.subject_id ? subjectById.get(p.subject_id) : null);
        const subjSem = normalizeSemester(subj?.semester);
        if (semesterFilter === 'unassigned') {
          if (subjSem !== null) return false;
        } else if (subjSem !== Number(semesterFilter)) {
          return false;
        }
      }

      if (q) {
        const subj = p.subjects || (p.subject_id ? subjectById.get(p.subject_id) : null);
        const matches =
          p.title?.toLowerCase().includes(q) ||
          p.content?.toLowerCase().includes(q) ||
          subj?.name?.toLowerCase().includes(q) ||
          subj?.code?.toLowerCase().includes(q);
        if (!matches) return false;
      }

      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'due_date') {
        const aHas = !!a.due_date;
        const bHas = !!b.due_date;

        // Posts without deadlines appear at the very top
        if (!aHas && !bHas) return new Date(b.created_at || 0) - new Date(a.created_at || 0);
        if (!aHas) return -1;
        if (!bHas) return 1;

        const diff = new Date(a.due_date) - new Date(b.due_date);
        return sortDirection === 'asc' ? diff : -diff;
      }

      // Default: created_at
      const diff = new Date(a.created_at || 0) - new Date(b.created_at || 0);
      return sortDirection === 'asc' ? diff : -diff;
    });
  }, [posts, statusFilter, typeFilter, subjectFilter, semesterFilter, searchQuery, subjectById, sortBy, sortDirection]);

  const confirmArchive = async () => {
    if (!archiveTarget) return;
    const target = archiveTarget;
    const previousPosts = posts;
    setArchiveTarget(null);
    setPosts((prev) =>
      prev.map((p) => (p.id === target.id ? { ...p, status: 'archived' } : p))
    );

    try {
      await updatePost(target.id, { status: 'archived' });
      toast.success('Post archived');
    } catch (err) {
      console.error('Error archiving post:', err);
      setPosts(previousPosts);
      toast.error(err.message || 'Failed to archive post');
    }
  };

  const handleRestore = async (post) => {
    const previousPosts = posts;
    setPosts((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, status: 'published' } : p))
    );

    try {
      await updatePost(post.id, { status: 'published' });
      toast.success('Post restored to published');
    } catch (err) {
      console.error('Error restoring post:', err);
      setPosts(previousPosts);
      toast.error(err.message || 'Failed to restore post');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const previousPosts = posts;
    setDeleteTarget(null);
    setPosts((prev) => prev.filter((p) => p.id !== target.id));

    try {
      await deletePost(target.id);
      toast.success('Post deleted');
    } catch (err) {
      console.error('Error deleting post:', err);
      setPosts(previousPosts);
      toast.error(err.message || 'Failed to delete post');
    }
  };

  const toggleSortDirection = () => {
    setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
  };

  // Clear selection when any filter changes
  useEffect(() => {
    setSelectedIds(new Set());
  }, [statusFilter, searchQuery, semesterFilter, subjectFilter, typeFilter]);

  const visibleIds = useMemo(() => sortedPosts.map((p) => p.id), [sortedPosts]);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
  const selectedCount = useMemo(
    () => visibleIds.filter((id) => selectedIds.has(id)).length,
    [visibleIds, selectedIds]
  );

  const toggleSelectPost = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleIds));
    }
  };

  const clearSelection = () => setSelectedIds(new Set());

  const handleBulkStatusUpdate = async (newStatus, label) => {
    const ids = visibleIds.filter((id) => selectedIds.has(id));
    if (ids.length === 0) return;

    const idSet = new Set(ids);
    const previousPosts = posts;
    setBulkBusy(true);
    setBulkActionModal(null);
    setSelectedIds(new Set());
    setPosts((prev) =>
      prev.map((p) => (idSet.has(p.id) ? { ...p, status: newStatus } : p))
    );

    try {
      await bulkUpdatePosts(ids, { status: newStatus });
      toast.success(`${ids.length} post${ids.length === 1 ? '' : 's'} ${label}`);
    } catch (err) {
      console.error('Bulk status update error:', err);
      setPosts(previousPosts);
      toast.error(err.message || `Failed to update selected posts`);
    } finally {
      setBulkBusy(false);
    }
  };

  const handleBulkDelete = async () => {
    const ids = visibleIds.filter((id) => selectedIds.has(id));
    if (ids.length === 0) return;

    const idSet = new Set(ids);
    const previousPosts = posts;
    setBulkBusy(true);
    setBulkActionModal(null);
    setSelectedIds(new Set());
    setPosts((prev) => prev.filter((p) => !idSet.has(p.id)));

    try {
      await bulkDeletePosts(ids);
      toast.success(`${ids.length} post${ids.length === 1 ? '' : 's'} deleted`);
    } catch (err) {
      console.error('Bulk delete error:', err);
      setPosts(previousPosts);
      toast.error(err.message || 'Failed to delete selected posts');
    } finally {
      setBulkBusy(false);
    }
  };

  const getPostsToExport = () => {
    if (selectedCount > 0) {
      return sortedPosts.filter((p) => selectedIds.has(p.id));
    }
    return sortedPosts;
  };

  const handleExportCSV = () => {
    const targetPosts = getPostsToExport();
    try {
      exportPostsToCSV(targetPosts);
      toast.success(`Exported ${targetPosts.length} post${targetPosts.length === 1 ? '' : 's'} to CSV`);
    } catch (err) {
      toast.error(err.message || 'Failed to export CSV');
    }
  };

  const handleExportPDF = () => {
    const targetPosts = getPostsToExport();
    const filterLabel = statusFilter === 'all' ? 'All Posts' : `${POST_STATUSES[statusFilter]?.label || statusFilter} Posts`;
    try {
      exportPostsToPDF(targetPosts, {
        title: `BatchHub — ${filterLabel}`,
        subtitle: selectedCount > 0 ? `Selected ${selectedCount} item(s)` : `Filtered view (${targetPosts.length} item${targetPosts.length === 1 ? '' : 's'})`,
      });
    } catch (err) {
      toast.error(err.message || 'Failed to export PDF');
    }
  };

  if (loading) return <LoadingSpinner />;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h2 className="text-xl font-bold text-[var(--color-text)]">All Posts</h2>

        {/* Status filter */}
        <div className="flex gap-1.5 overflow-x-auto touch-scroll py-0.5 -mx-3 px-3 sm:mx-0 sm:px-0">
          {['all', 'published', 'draft', 'archived'].map((s) => (
            <button
              key={s}
              onClick={() => handleStatusFilterChange(s)}
              className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap min-h-[34px] transition-all active:scale-[0.98] ${
                statusFilter === s
                  ? 'badge-inverse font-semibold'
                  : 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-light)]'
              }`}
            >
              {s === 'all' ? 'All' : POST_STATUSES[s]?.label || s}
              <span className="ml-1 opacity-60">
                ({statusCounts[s] ?? 0})
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Search & Facet Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-12 gap-2">
        <div className="relative sm:col-span-3 lg:col-span-5">
          <Search
            size={14}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--color-text-dim)] pointer-events-none"
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search posts by title, content, or subject..."
            aria-label="Search posts"
            className="input-field h-10 !pl-9 !pr-8 text-xs sm:text-sm bg-[var(--color-surface)]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--color-text-dim)] hover:text-[var(--color-text)] p-1"
            >
              <X size={13} />
            </button>
          )}
        </div>

        <select
          aria-label="Filter by semester"
          value={semesterFilter}
          onChange={(e) => handleSemesterFilterChange(e.target.value)}
          className="input-field h-10 lg:col-span-2 text-xs bg-[var(--color-surface)]"
        >
          <option value="all">All Semesters</option>
          {availableSemesters.map((sem) => (
            <option key={sem} value={String(sem)}>
              Sem {sem}{activeSemester === sem ? ' (Active)' : ''}
            </option>
          ))}
          <option value="unassigned">Unassigned</option>
        </select>

        <select
          aria-label="Filter by subject"
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="input-field h-10 lg:col-span-3 text-xs bg-[var(--color-surface)]"
        >
          <option value="">All Subjects</option>
          <option value="unassigned">General / No Subject</option>
          <SubjectSelectOptions subjects={filteredDropdownSubjects} activeSemester={activeSemester} />
        </select>

        <select
          aria-label="Filter by type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="input-field h-10 lg:col-span-2 text-xs bg-[var(--color-surface)]"
        >
          <option value="">All Types</option>
          {CONTENT_TYPE_LIST.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {hasActiveFilters && (
        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[var(--color-text-muted)]">
          <span>
            Showing {sortedPosts.length} matching {sortedPosts.length === 1 ? 'post' : 'posts'}
          </span>
          <button
            type="button"
            onClick={clearFilters}
            className="text-[var(--color-amber)] hover:underline uppercase tracking-[0.04em]"
          >
            Clear filters
          </button>
        </div>
      )}

      {/* Sort controls */}
      <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
        <span className="text-[10px] uppercase tracking-[0.05em] font-medium text-[var(--color-text-dim)] mr-0.5">
          Sort by
        </span>
        {SORT_OPTIONS.map(({ key, label, icon: SortIcon }) => (
          <button
            key={key}
            onClick={() => setSortBy(key)}
            className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium min-h-[34px] transition-all active:scale-[0.98] ${
              sortBy === key
                ? 'badge-inverse font-semibold'
                : 'bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)]'
            }`}
          >
            <SortIcon size={12} />
            {label}
          </button>
        ))}
        <button
          onClick={toggleSortDirection}
          title={sortDirection === 'asc' ? 'Earliest first' : 'Latest first'}
          className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium min-h-[34px] bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-light)] transition-all active:scale-[0.98]"
        >
          <ArrowUpDown size={12} />
          {sortDirection === 'asc' ? '↑ Asc' : '↓ Desc'}
        </button>

        {sortBy === 'due_date' && (
          <span className="text-[10px] text-[var(--color-text-dim)] italic ml-1 w-full sm:w-auto">
            Posts without deadlines appear first
          </span>
        )}

        <div className="flex items-center gap-1.5 sm:ml-auto w-full sm:w-auto pt-1 sm:pt-0">
          <button
            type="button"
            disabled={sortedPosts.length === 0}
            onClick={handleExportCSV}
            title={selectedCount > 0 ? `Export ${selectedCount} selected to CSV` : 'Export filtered posts to CSV'}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium min-h-[34px] bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-light)] disabled:opacity-40 transition-all"
          >
            <Download size={12} />
            CSV
          </button>
          <button
            type="button"
            disabled={sortedPosts.length === 0}
            onClick={handleExportPDF}
            title={selectedCount > 0 ? `Export ${selectedCount} selected to PDF` : 'Export filtered posts to PDF'}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium min-h-[34px] bg-[var(--color-surface)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-light)] disabled:opacity-40 transition-all"
          >
            <FileText size={12} />
            PDF
          </button>
        </div>
      </div>

      {/* Bulk selection bar */}
      {sortedPosts.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-[var(--color-surface)] border border-[var(--color-border)]">
          <button
            type="button"
            onClick={toggleSelectAll}
            className="flex items-center gap-2 text-xs font-medium text-[var(--color-text-muted)] hover:text-[var(--color-text)] transition-colors min-h-[30px]"
          >
            {allVisibleSelected ? (
              <CheckSquare size={15} className="text-[var(--color-amber)]" />
            ) : (
              <Square size={15} />
            )}
            <span>
              {allVisibleSelected ? 'Deselect all' : `Select all (${sortedPosts.length})`}
            </span>
          </button>

          {selectedCount > 0 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-xs font-semibold text-[var(--color-amber)] mr-1">
                {selectedCount} selected
              </span>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => handleBulkStatusUpdate('published', 'published')}
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[var(--color-surface-2)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[var(--color-border-light)] disabled:opacity-50 transition-colors min-h-[32px]"
              >
                <ArchiveRestore size={12} />
                Publish
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => setBulkActionModal('archive')}
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[var(--color-surface-2)] border border-[var(--color-border)] text-[var(--color-text)] hover:border-[var(--color-border-light)] disabled:opacity-50 transition-colors min-h-[32px]"
              >
                <Archive size={12} />
                Archive
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => setBulkActionModal('delete')}
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-red-500/10 border border-red-500/30 text-red-400 hover:bg-red-500/20 disabled:opacity-50 transition-colors min-h-[32px]"
              >
                <Trash2 size={12} />
                Delete
              </button>
              <button
                type="button"
                onClick={clearSelection}
                title="Clear selection"
                aria-label="Clear selection"
                className="p-1.5 text-[var(--color-text-dim)] hover:text-[var(--color-text)] min-h-[32px] min-w-[32px] flex items-center justify-center"
              >
                <X size={14} />
              </button>
            </div>
          )}
        </div>
      )}

      {sortedPosts.length === 0 ? (
        <EmptyState
          title="No posts"
          description="No posts match the selected filter."
          action={
            hasActiveFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="px-4 py-2 min-h-[40px] border border-[var(--color-border)] bg-[var(--color-surface)] hover:border-[var(--color-border-light)] text-[11px] font-mono uppercase tracking-[0.06em] text-[var(--color-text)] transition-colors"
              >
                Clear filters
              </button>
            ) : null
          }
        />
      ) : (
        <div className="space-y-2.5">
          {sortedPosts.map((post) => {
            const isSelected = selectedIds.has(post.id);
            return (
            <div
              key={post.id}
              className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 sm:px-4 sm:py-3 border transition-all group ${
                isSelected
                  ? 'bg-[var(--color-surface-2)] border-[var(--color-amber)]'
                  : 'bg-[var(--color-surface)] border-[var(--color-border)] hover:border-[var(--color-border-light)]'
              }`}
            >
              {/* Selection checkbox + Info */}
              <div className="flex items-start gap-3 flex-1 min-w-0">
                <button
                  type="button"
                  onClick={() => toggleSelectPost(post.id)}
                  aria-label={isSelected ? `Deselect ${post.title}` : `Select ${post.title}`}
                  className="mt-0.5 shrink-0 text-[var(--color-text-dim)] hover:text-[var(--color-text)] transition-colors min-h-[24px] min-w-[24px] flex items-center justify-center"
                >
                  {isSelected ? (
                    <CheckSquare size={16} className="text-[var(--color-amber)]" />
                  ) : (
                    <Square size={16} />
                  )}
                </button>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                  <Badge type={post.type} />
                  {post.subjects && <Badge subject={post.subjects} />}
                  {post.subjects?.semester && (
                    <span className="text-[9px] font-mono uppercase tracking-[0.06em] px-1.5 py-0.5 border border-[var(--color-border)] bg-[var(--color-surface-2)] text-[var(--color-text-muted)]">
                      Sem {post.subjects.semester}
                    </span>
                  )}
                  <span
                    className="text-[10px] font-medium px-1.5 py-0.5"
                    style={{
                      background: (POST_STATUSES[post.status]?.color || '#888') + '15',
                      color: POST_STATUSES[post.status]?.color || '#888',
                    }}
                  >
                    {POST_STATUSES[post.status]?.label || post.status}
                  </span>
                  {post.is_pinned && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 bg-[var(--color-surface-2)] text-[var(--color-accent)] border border-[var(--color-accent)]/30">
                      <Pin size={10} className="fill-current rotate-45" />
                      Pinned{post.pinned_until ? ` (until ${format(new Date(post.pinned_until), 'dd-MM · h:mm a')})` : ''}
                    </span>
                  )}
                  {post.status === 'draft' && post.publish_at && new Date(post.publish_at).getTime() > Date.now() && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 bg-[var(--color-amber)]/10 text-[var(--color-amber)] border border-[var(--color-amber)]/30">
                      <Clock size={10} />
                      Scheduled: {format(new Date(post.publish_at), 'dd-MM-yyyy · h:mm a')}
                    </span>
                  )}
                </div>
                <p className="text-sm font-medium text-[var(--color-text)] break-words sm:truncate">
                  {post.title}
                </p>
                {post.due_date && (
                  <div className="flex items-center gap-2.5 sm:gap-3 text-xs text-[var(--color-text-dim)] mt-1 flex-wrap">
                    <span className="text-red-400/90 font-medium">
                      Due: {format(new Date(post.due_date), 'dd-MM-yyyy · h:mm a')}
                    </span>
                  </div>
                )}
              </div>
              </div>

              {/* Actions - Always visible */}
              <div className="flex items-center gap-1.5 shrink-0 pt-2.5 sm:pt-0 border-t border-[var(--color-border)]/50 sm:border-t-0 opacity-100 justify-end">
                <ActionButton
                  icon={Eye}
                  label="View Post"
                  onClick={() => window.open(`/post/${post.id}`, '_blank')}
                />
                <ActionButton
                  icon={Edit2}
                  label="Edit Post"
                  onClick={() => {
                    setCachedPost(post);
                    navigate(`/admin/edit/${post.id}`);
                  }}
                />
                {post.status !== 'archived' ? (
                  <ActionButton
                    icon={Archive}
                    label="Archive Post"
                    onClick={() => setArchiveTarget(post)}
                  />
                ) : (
                  <ActionButton
                    icon={ArchiveRestore}
                    label="Restore Post"
                    onClick={() => handleRestore(post)}
                  />
                )}
                <ActionButton
                  icon={Trash2}
                  label="Delete Post"
                  danger
                  onClick={() => setDeleteTarget(post)}
                />
              </div>
            </div>
            );
          })}
        </div>
      )}

      {/* Archive confirmation modal */}
      <Modal
        isOpen={!!archiveTarget}
        onClose={() => setArchiveTarget(null)}
        title="Archive Post"
      >
        <p className="text-sm text-[var(--color-text-muted)] mb-4">
          Are you sure you want to archive <strong className="text-[var(--color-text)]">"{archiveTarget?.title}"</strong>? It will be hidden from the student feed and moved to the Archived section.
        </p>
        <div className="flex gap-3 justify-end">
          <button
            onClick={() => setArchiveTarget(null)}
            className="px-4 py-2 text-sm font-medium text-[var(--color-text-muted)] hover:bg-[var(--color-surface-2)] transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={confirmArchive}
            className="btn-primary px-4 py-2 text-sm font-semibold transition-colors"
          >
            Archive Post
          </button>
        </div>
      </Modal>

      {/* Delete confirmation modal */}
      <Modal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete Post"
      >
        <p className="text-sm text-[var(--color-text-muted)] mb-4">
          Are you sure you want to delete <strong className="text-[var(--color-text)]">"{deleteTarget?.title}"</strong>? This action cannot be undone.
        </p>
        <div className="flex gap-3 justify-end">
          <button
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 text-sm font-medium text-[var(--color-text-muted)] hover:bg-[var(--color-surface-2)] transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleDelete}
            className="px-4 py-2 text-sm font-medium bg-red-500 hover:bg-red-600 text-white transition-colors"
          >
            Delete
          </button>
        </div>
      </Modal>

      {/* Bulk archive confirmation modal */}
      <Modal
        isOpen={bulkActionModal === 'archive'}
        onClose={() => setBulkActionModal(null)}
        title={`Archive ${selectedCount} Post${selectedCount === 1 ? '' : 's'}`}
      >
        <p className="text-sm text-[var(--color-text-muted)] mb-4">
          Are you sure you want to archive <strong className="text-[var(--color-text)]">{selectedCount} selected post{selectedCount === 1 ? '' : 's'}</strong>? They will be hidden from the student feed and moved to the Archived section.
        </p>
        <div className="flex gap-3 justify-end">
          <button
            onClick={() => setBulkActionModal(null)}
            className="px-4 py-2 text-sm font-medium text-[var(--color-text-muted)] hover:bg-[var(--color-surface-2)] transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={() => handleBulkStatusUpdate('archived', 'archived')}
            className="btn-primary px-4 py-2 text-sm font-semibold transition-colors"
          >
            Archive Selected
          </button>
        </div>
      </Modal>

      {/* Bulk delete confirmation modal */}
      <Modal
        isOpen={bulkActionModal === 'delete'}
        onClose={() => setBulkActionModal(null)}
        title={`Delete ${selectedCount} Post${selectedCount === 1 ? '' : 's'}`}
      >
        <p className="text-sm text-[var(--color-text-muted)] mb-4">
          Are you sure you want to permanently delete <strong className="text-[var(--color-text)]">{selectedCount} selected post{selectedCount === 1 ? '' : 's'}</strong>? This action cannot be undone.
        </p>
        <div className="flex gap-3 justify-end">
          <button
            onClick={() => setBulkActionModal(null)}
            className="px-4 py-2 text-sm font-medium text-[var(--color-text-muted)] hover:bg-[var(--color-surface-2)] transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleBulkDelete}
            className="px-4 py-2 text-sm font-medium bg-red-500 hover:bg-red-600 text-white transition-colors"
          >
            Delete Selected
          </button>
        </div>
      </Modal>
    </div>
  );
}

function ActionButton({ icon: Icon, label, onClick, danger = false }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick(e);
      }}
      title={label}
      aria-label={label}
      className={`p-2 transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center border ${
        danger
          ? 'bg-red-500/10 border-red-500/20 text-red-400 hover:bg-red-500/20'
          : 'bg-[var(--color-surface-2)] border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-surface-3)] hover:border-[var(--color-border-light)]'
      }`}
    >
      <Icon size={15} />
    </button>
  );
}
