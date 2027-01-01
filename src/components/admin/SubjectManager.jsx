import { useState, useEffect, useMemo } from 'react';
import { Plus, Edit2, Trash2, Check, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import Modal from '../ui/Modal';
import { LoadingSpinner } from '../ui/LoadingState';
import EmptyState from '../ui/EmptyState';
import { useSubjects } from '../../hooks/useSubjects';
import { useActiveSemester } from '../../hooks/useActiveSemester';
import {
  createSubject,
  updateSubject,
  deleteSubject,
  fetchAllPosts,
  peekAllPosts,
  fetchAllNotes,
  peekAllNotes,
} from '../../lib/api';
import {
  normalizeSemester,
  getSubjectSemesters,
  groupSubjectsBySemester,
  isSubjectVisibleInSemester,
} from '../../lib/semesters';
import { SEMESTER_OPTIONS } from '../../lib/constants';

const COLOR_PRESETS = [
  '#6366f1', '#10b981', '#f59e0b', '#3b82f6', '#ef4444',
  '#f97316', '#8b5cf6', '#ec4899', '#14b8a6', '#64748b',
];

export default function SubjectManager() {
  const { subjects, loading, setSubjects } = useSubjects();
  const { activeSemester } = useActiveSemester();
  const [posts, setPosts] = useState(() => peekAllPosts() || []);
  const [notes, setNotes] = useState(() => peekAllNotes() || []);
  const [semesterFilter, setSemesterFilter] = useState('all'); // 'all' | 'unassigned' | '<number>'
  const [showForm, setShowForm] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState({ name: '', code: '', color: '#6366f1', semester: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchAllPosts()
      .then((data) => {
        if (!cancelled) setPosts(data || []);
      })
      .catch(() => {});
    fetchAllNotes()
      .then((data) => {
        if (!cancelled) setNotes(data || []);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Per-subject post & note counts
  const countsBySubject = useMemo(() => {
    const map = {};
    for (const p of posts) {
      if (p.subject_id) {
        if (!map[p.subject_id]) map[p.subject_id] = { posts: 0, notes: 0 };
        map[p.subject_id].posts++;
      }
    }
    for (const n of notes) {
      if (n.subject_id) {
        if (!map[n.subject_id]) map[n.subject_id] = { posts: 0, notes: 0 };
        map[n.subject_id].notes++;
      }
    }
    return map;
  }, [posts, notes]);

  // Discover distinct semesters + counts
  const { semesterChips, unassignedCount, activeExactCount } = useMemo(() => {
    const bySem = new Map();
    let unassigned = 0;
    for (const s of subjects) {
      const sem = normalizeSemester(s.semester);
      if (sem === null) unassigned++;
      else bySem.set(sem, (bySem.get(sem) || 0) + 1);
    }

    const sems = getSubjectSemesters(subjects);
    if (activeSemester && !sems.includes(activeSemester)) {
      sems.unshift(activeSemester);
    }
    const ordered = [...new Set(sems)].sort((a, b) => {
      if (activeSemester) {
        if (a === activeSemester) return -1;
        if (b === activeSemester) return 1;
      }
      return b - a;
    });

    return {
      semesterChips: ordered.map((sem) => ({
        sem,
        count: bySem.get(sem) || 0,
        isActive: Boolean(activeSemester && sem === activeSemester),
      })),
      unassignedCount: unassigned,
      activeExactCount: activeSemester ? bySem.get(activeSemester) || 0 : subjects.length,
    };
  }, [subjects, activeSemester]);

  const filteredSubjects = useMemo(() => {
    if (semesterFilter === 'all') return subjects;
    if (semesterFilter === 'unassigned') {
      return subjects.filter((s) => normalizeSemester(s.semester) === null);
    }
    const target = Number(semesterFilter);
    return subjects.filter((s) => normalizeSemester(s.semester) === target);
  }, [subjects, semesterFilter]);

  const groupedSubjects = useMemo(
    () => groupSubjectsBySemester(filteredSubjects, activeSemester),
    [filteredSubjects, activeSemester]
  );

  const openCreate = (explicitSemester) => {
    let defaultSem = '';
    if (explicitSemester !== undefined) {
      defaultSem = explicitSemester ? String(explicitSemester) : '';
    } else if (semesterFilter !== 'all' && semesterFilter !== 'unassigned') {
      defaultSem = semesterFilter;
    } else if (semesterFilter === 'all' && activeSemester) {
      defaultSem = String(activeSemester);
    }
    setForm({ name: '', code: '', color: '#6366f1', semester: defaultSem });
    setEditTarget(null);
    setShowForm(true);
  };

  const openEdit = (subject) => {
    setForm({
      name: subject.name,
      code: subject.code || '',
      color: subject.color || '#6366f1',
      semester: subject.semester ? String(subject.semester) : '',
    });
    setEditTarget(subject);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditTarget(null);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast.error('Subject name is required');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...form,
        semester: form.semester ? Number(form.semester) : null,
      };
      if (editTarget) {
        const updated = await updateSubject(editTarget.id, payload);
        setSubjects((prev) =>
          prev
            .map((s) => (s.id === editTarget.id ? updated : s))
            .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
        );
        toast.success('Subject updated');
      } else {
        const created = await createSubject(payload);
        setSubjects((prev) =>
          [...prev, created].sort((a, b) => (a.name || '').localeCompare(b.name || ''))
        );
        toast.success('Subject created');
      }
      closeForm();
    } catch (err) {
      toast.error(err.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    const previousSubjects = subjects;
    setDeleteTarget(null);
    setSubjects((prev) => prev.filter((s) => s.id !== target.id));

    try {
      await deleteSubject(target.id);
      toast.success('Subject deleted');
    } catch (err) {
      setSubjects(previousSubjects);
      toast.error(err.message || 'Failed to delete');
    }
  };

  if (loading) return <LoadingSpinner />;

  const deleteCounts = deleteTarget ? (countsBySubject[deleteTarget.id] || { posts: 0, notes: 0 }) : { posts: 0, notes: 0 };

  return (
    <div className="space-y-4 sm:space-y-5 w-full animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 sm:pb-4 border-b border-[var(--color-border)]">
        <div>
          <h2 className="text-xl sm:text-2xl font-display font-medium text-[var(--color-text)] tracking-[-0.01em]">
            Subjects
          </h2>
          <p className="text-[length:var(--text-xs)] text-[var(--color-text-muted)] mt-1 font-light">
            {activeSemester
              ? `Active semester: Semester ${activeSemester} — matching and unassigned subjects appear on Home.`
              : 'All subjects appear on student Home (no active semester filter set).'}
          </p>
        </div>
        <button
          onClick={() => openCreate()}
          className="btn-primary flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-sm font-semibold transition-colors shrink-0 self-start sm:self-auto"
        >
          <Plus size={14} />
          Add Subject
        </button>
      </div>

      {/* Semester Filter Chips */}
      {(semesterChips.length > 0 || unassignedCount > 0) && (
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto touch-scroll py-0.5 min-w-0">
            <button
              type="button"
              onClick={() => setSemesterFilter('all')}
              className={`px-3 py-1.5 min-h-[36px] text-[11px] font-mono uppercase tracking-[0.04em] border transition-colors shrink-0 whitespace-nowrap ${
                semesterFilter === 'all'
                  ? 'badge-inverse font-semibold border-[var(--color-text)]'
                  : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-light)]'
              }`}
            >
              All ({subjects.length})
            </button>

            {semesterChips.map(({ sem, count, isActive }) => {
              const key = String(sem);
              const selected = semesterFilter === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSemesterFilter(key)}
                  className={`px-3 py-1.5 min-h-[36px] text-[11px] font-mono uppercase tracking-[0.04em] border transition-colors shrink-0 whitespace-nowrap flex items-center gap-1.5 ${
                    selected
                      ? 'badge-inverse font-semibold border-[var(--color-text)]'
                      : isActive
                      ? 'border-[var(--color-amber)]/50 bg-[var(--color-amber-dim)] text-[var(--color-amber)] hover:border-[var(--color-amber)]'
                      : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-light)]'
                  }`}
                >
                  <span>Sem {sem}</span>
                  {isActive && <span className="text-[9px] opacity-90">· Active</span>}
                  <span className="opacity-70">({count})</span>
                </button>
              );
            })}

            {unassignedCount > 0 && (
              <button
                type="button"
                onClick={() => setSemesterFilter('unassigned')}
                className={`px-3 py-1.5 min-h-[36px] text-[11px] font-mono uppercase tracking-[0.04em] border transition-colors shrink-0 whitespace-nowrap ${
                  semesterFilter === 'unassigned'
                    ? 'badge-inverse font-semibold border-[var(--color-text)]'
                    : 'border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:border-[var(--color-border-light)]'
                }`}
              >
                Unassigned ({unassignedCount})
              </button>
            )}
          </div>

          {activeSemester && (
            <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--color-text-dim)] shrink-0 whitespace-nowrap">
              <span className="text-[var(--color-amber)]">
                {subjects.filter((s) => isSubjectVisibleInSemester(s, activeSemester)).length} on Home
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {subjects.filter((s) => !isSubjectVisibleInSemester(s, activeSemester)).length} hidden
              </span>
            </div>
          )}
        </div>
      )}

      {/* Warning banner when active semester has 0 subjects */}
      {activeSemester && activeExactCount === 0 && unassignedCount === 0 && semesterFilter === 'all' && (
        <div className="p-3 bg-[var(--color-amber-dim)] border border-[var(--color-amber)]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2 text-xs text-[var(--color-text)] leading-relaxed">
            <AlertTriangle size={14} className="text-[var(--color-amber)] shrink-0 mt-0.5" />
            <span>
              No subjects assigned to <strong>Semester {activeSemester}</strong> yet — Home subject filters are currently hidden for students.
            </span>
          </div>
          <button
            type="button"
            onClick={() => openCreate(activeSemester)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] text-[11px] font-mono uppercase tracking-[0.04em] border border-[var(--color-amber)]/50 text-[var(--color-amber)] hover:bg-[var(--color-amber)]/10 transition-colors shrink-0 self-start sm:self-center"
          >
            <Plus size={12} />
            Add Sem {activeSemester} Subject
          </button>
        </div>
      )}

      {filteredSubjects.length === 0 ? (
        <EmptyState
          title={semesterFilter !== 'all' ? `No subjects in this filter` : 'No subjects'}
          description={
            semesterFilter !== 'all' && semesterFilter !== 'unassigned'
              ? `No subjects are tagged Semester ${semesterFilter} yet.`
              : 'Add subjects to organize your posts and study notes.'
          }
          action={
            semesterFilter !== 'all' && semesterFilter !== 'unassigned' ? (
              <button
                type="button"
                onClick={() => openCreate(Number(semesterFilter))}
                className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold uppercase tracking-[0.04em]"
              >
                <Plus size={13} />
                Add Sem {semesterFilter} Subject
              </button>
            ) : null
          }
        />
      ) : (
        <div className="space-y-5">
          {groupedSubjects.map((group) => (
            <div key={group.key} className="space-y-2">
              {semesterFilter === 'all' && (groupedSubjects.length > 1 || group.semester !== null) && (
                <div className="section-divider">
                  <span>
                    {group.label} · {group.subjects.length}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-2.5 sm:gap-3 items-stretch">
                {group.subjects.map((subject) => {
                  const counts = countsBySubject[subject.id] || { posts: 0, notes: 0 };
                  const visibleOnHome = isSubjectVisibleInSemester(subject, activeSemester);
                  return (
                    <div
                      key={subject.id}
                      className="flex items-center gap-3 px-4 py-3.5 bg-[var(--color-surface)] border border-[var(--color-border)] hover:border-[var(--color-border-light)] transition-all group h-full"
                    >
                      <div
                        className="w-2.5 h-2.5 rotate-45 shrink-0"
                        style={{ background: subject.color || '#6366f1' }}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-[var(--color-text)] leading-snug line-clamp-2">
                          {subject.name}
                        </p>
                        <div className="flex items-center gap-x-2 gap-y-1 mt-1.5 flex-wrap text-xs text-[var(--color-text-dim)] font-mono">
                          {subject.code && <span>{subject.code}</span>}
                          {subject.code && <span aria-hidden="true">·</span>}
                          <span>
                            {counts.posts} {counts.posts === 1 ? 'post' : 'posts'} · {counts.notes} {counts.notes === 1 ? 'note' : 'notes'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                          {subject.semester ? (
                            <span className="px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-[0.06em] border border-[var(--color-border-light)] bg-[var(--color-surface-2)] text-[var(--color-text-muted)]">
                              Sem {subject.semester}
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-[0.06em] border border-[var(--color-border)] text-[var(--color-text-dim)]">
                              All Sems
                            </span>
                          )}
                          {activeSemester && (
                            visibleOnHome ? (
                              <span className="px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-[0.06em] bg-[var(--color-amber-dim)] border border-[var(--color-amber)]/35 text-[var(--color-amber)]">
                                On Home
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-[0.06em] border border-[var(--color-border)] text-[var(--color-text-dim)]">
                                Hidden on Home
                              </span>
                            )
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => openEdit(subject)}
                          title="Edit Subject"
                          aria-label={`Edit ${subject.name}`}
                          className="p-2 bg-[var(--color-surface-2)] border border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-surface-3)] transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
                        >
                          <Edit2 size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(subject)}
                          title="Delete Subject"
                          aria-label={`Delete ${subject.name}`}
                          className="p-2 bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 active:bg-red-500/30 transition-colors min-h-[40px] min-w-[40px] flex items-center justify-center"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create/Edit Modal */}
      <Modal
        isOpen={showForm}
        onClose={closeForm}
        title={editTarget ? 'Edit Subject' : 'New Subject'}
      >
        <form onSubmit={(e) => { e.preventDefault(); handleSave(); }} className="space-y-4">
          <div>
            <label className="text-sm font-medium text-[var(--color-text)] block mb-1.5">
              Name <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
              placeholder="e.g. Data Structures"
              className="input-field min-h-[42px]"
              autoFocus
            />
          </div>
          <div>
            <label className="text-sm font-medium text-[var(--color-text)] block mb-1.5">
              Code
            </label>
            <input
              type="text"
              value={form.code}
              onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value }))}
              placeholder="e.g. CS201"
              className="input-field min-h-[42px]"
            />
          </div>
          <div>
            <label htmlFor="subject-semester" className="text-sm font-medium text-[var(--color-text)] block mb-1.5">
              Semester
            </label>
            <select
              id="subject-semester"
              value={form.semester}
              onChange={(e) => setForm((prev) => ({ ...prev, semester: e.target.value }))}
              className="input-field min-h-[42px]"
            >
              <option value="">Not assigned (shown in all)</option>
              {SEMESTER_OPTIONS.map((sem) => (
                <option key={sem} value={String(sem)}>
                  Semester {sem}{activeSemester === sem ? ' (Active)' : ''}
                </option>
              ))}
            </select>
            {activeSemester && form.semester && Number(form.semester) !== activeSemester && (
              <p className="text-xs text-[var(--color-amber)] mt-1">
                Note: Active semester is Semester {activeSemester}, so this subject will be hidden from student Home filters (still shown in Archive &amp; Notes).
              </p>
            )}
          </div>
          <div>
            <label className="text-sm font-medium text-[var(--color-text)] block mb-1.5">
              Color
            </label>
            <div className="flex flex-wrap gap-4 py-2">
              {COLOR_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setForm((prev) => ({ ...prev, color: c }))}
                  className="w-7 h-7 rotate-45 border transition-all hover:scale-110 active:scale-95 flex items-center justify-center min-h-[28px] min-w-[28px]"
                  style={{
                    background: c,
                    borderColor: form.color === c ? '#ffffff' : 'transparent',
                    boxShadow: form.color === c ? '0 0 0 2px #ffffff' : 'none',
                  }}
                  title={c}
                >
                  {form.color === c && <Check size={12} className="text-white -rotate-45 stroke-[3]" />}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-3 justify-end pt-3">
            <button
              type="button"
              onClick={closeForm}
              className="px-4 py-2.5 min-h-[42px] border border-[var(--color-border)] text-sm text-[var(--color-text-muted)] hover:bg-[var(--color-surface-2)] active:bg-[var(--color-surface-3)] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="btn-primary flex items-center gap-2 px-5 py-2.5 min-h-[42px] active:scale-[0.99] disabled:opacity-60 text-sm font-semibold transition-all"
            >
              {saving ? (
                <div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
              ) : null}
              {editTarget ? 'Update' : 'Create'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Delete confirmation */}
      <Modal
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        title="Delete Subject"
      >
        <p className="text-sm text-[var(--color-text-muted)] mb-4">
          Delete <strong className="text-[var(--color-text)]">"{deleteTarget?.name}"</strong>?
          {deleteCounts.posts > 0 || deleteCounts.notes > 0
            ? ` Its ${deleteCounts.posts} post${deleteCounts.posts === 1 ? '' : 's'} and ${deleteCounts.notes} note${deleteCounts.notes === 1 ? '' : 's'} will have their subject cleared (moved to General / Uncategorized).`
            : ' Any posts or notes using this subject will have their subject cleared.'}
        </p>
        <div className="flex gap-3 justify-end">
          <button
            onClick={() => setDeleteTarget(null)}
            className="px-4 py-2 border border-[var(--color-border)] text-sm text-[var(--color-text-muted)] hover:bg-[var(--color-surface-2)] transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleDelete}
            className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white text-sm font-semibold transition-colors"
          >
            Delete
          </button>
        </div>
      </Modal>
    </div>
  );
}
