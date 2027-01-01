import { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, RotateCcw, Check, Save, FolderOpen, AlertCircle, Layers, AlertTriangle, ArrowRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { useCollegeMaterial } from '../../hooks/useCollegeMaterial';
import { useActiveSemester } from '../../hooks/useActiveSemester';
import { useSubjects } from '../../hooks/useSubjects';
import { fetchAllPosts, peekAllPosts } from '../../lib/api';
import { getSemesterImpact } from '../../lib/semesters';
import { DEFAULT_COLLEGE_MATERIAL_URL, SEMESTER_OPTIONS } from '../../lib/constants';
import { LoadingSpinner } from '../ui/LoadingState';

function isValidUrl(string) {
  if (!string || typeof string !== 'string') return false;
  try {
    const url = new URL(string.trim());
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export default function SettingsManager() {
  const { materialUrl, loading, updateUrl } = useCollegeMaterial();
  const { activeSemester, updateSemester } = useActiveSemester();
  const { subjects, loading: subjectsLoading } = useSubjects();
  const [allPosts, setAllPosts] = useState(() => peekAllPosts() || []);
  const [postsLoading, setPostsLoading] = useState(() => !peekAllPosts());
  const [urlInput, setUrlInput] = useState(materialUrl || DEFAULT_COLLEGE_MATERIAL_URL);
  const [saving, setSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [semesterInput, setSemesterInput] = useState(activeSemester ? String(activeSemester) : '');
  const [savingSemester, setSavingSemester] = useState(false);
  const [savedSemester, setSavedSemester] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchAllPosts()
      .then((data) => {
        if (!cancelled) setAllPosts(data || []);
      })
      .catch(() => {
        // Impact preview degrades gracefully without blocking settings
      })
      .finally(() => {
        if (!cancelled) setPostsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const semesterImpact = useMemo(
    () => getSemesterImpact(semesterInput ? Number(semesterInput) : null, subjects, allPosts),
    [semesterInput, subjects, allPosts]
  );

  // Sync state if initial fetch completes after mount
  useEffect(() => {
    if (materialUrl) {
      setUrlInput(materialUrl);
    }
  }, [materialUrl]);

  useEffect(() => {
    setSemesterInput(activeSemester ? String(activeSemester) : '');
  }, [activeSemester]);

  const isSemesterChanged = semesterInput !== (activeSemester ? String(activeSemester) : '');

  const handleSaveSemester = async (e) => {
    e?.preventDefault();
    setSavingSemester(true);
    setSavedSemester(false);
    try {
      await updateSemester(semesterInput ? Number(semesterInput) : null);
      setSavedSemester(true);
      toast.success(
        semesterInput
          ? `Active semester set to Semester ${semesterInput}!`
          : 'Active semester filter cleared (showing all semesters).'
      );
      setTimeout(() => setSavedSemester(false), 3000);
    } catch (err) {
      toast.error(err.message || 'Failed to update active semester');
    } finally {
      setSavingSemester(false);
    }
  };

  const isChanged = urlInput.trim() !== (materialUrl || '').trim();
  const isDefault = urlInput.trim() === DEFAULT_COLLEGE_MATERIAL_URL;
  const urlValid = isValidUrl(urlInput);

  const handleSave = async (e) => {
    e?.preventDefault();
    const trimmed = urlInput.trim();

    if (!trimmed) {
      toast.error('The link cannot be empty.');
      return;
    }

    if (!isValidUrl(trimmed)) {
      toast.error('Please enter a valid URL starting with https:// or http://');
      return;
    }

    setSaving(true);
    setSavedSuccess(false);

    try {
      await updateUrl(trimmed);
      setSavedSuccess(true);
      toast.success('College Material link updated successfully!');
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err) {
      toast.error(err.message || 'Failed to update link');
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setUrlInput(DEFAULT_COLLEGE_MATERIAL_URL);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <LoadingSpinner size={32} />
      </div>
    );
  }

  return (
    <div className="w-full space-y-5 sm:space-y-6 animate-fade-in">
      {/* Page Header */}
      <div className="pb-3 sm:pb-4 border-b border-[var(--color-border)]">
        <h2 className="text-xl sm:text-2xl font-display font-medium text-[var(--color-text)] tracking-[-0.01em]">
          App Settings
        </h2>
        <p className="text-[length:var(--text-xs)] sm:text-[length:var(--text-sm)] text-[var(--color-text-muted)] mt-1 font-light">
          Manage system configurations, global batch resource links, and navigation items.
        </p>
      </div>

      {/* Responsive 2-column grid on xl+ */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 sm:gap-6 items-stretch">
      {/* Active Semester Section */}
      <div className="border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-6 flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-[var(--color-amber-dim)] flex items-center justify-center shrink-0 border border-[var(--color-border)]">
              <Layers size={18} className="text-[var(--color-amber)]" />
            </div>
            <div>
              <h3 className="text-[length:var(--text-sm)] sm:text-[length:var(--text-base)] font-medium text-[var(--color-text)] tracking-[0.005em]">
                Active Semester
              </h3>
              <p className="text-[11px] sm:text-[length:var(--text-xs)] text-[var(--color-text-muted)] mt-0.5 font-light">
                Focus Home &amp; Calendar filter bars on the current semester while keeping past semesters intact in Archive &amp; Notes.
              </p>
            </div>
          </div>
        </div>

        {/* Informational callout */}
        <div className="p-3 bg-[var(--color-surface-2)]/60 border-l-2 border-[var(--color-amber)] text-[length:var(--text-xs)] text-[var(--color-text-muted)] leading-relaxed">
          Switching the active semester immediately updates subject filters on Home and Calendar. Posts, notes, and archive records from past semesters remain safely intact.
        </div>

        <form onSubmit={handleSaveSemester} className="flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="space-y-1.5 flex-1">
            <label
              htmlFor="active-semester-select"
              className="block text-[11px] uppercase tracking-[0.08em] font-medium text-[var(--color-text-dim)]"
            >
              Current Semester
            </label>
            <select
              id="active-semester-select"
              value={semesterInput}
              onChange={(e) => setSemesterInput(e.target.value)}
              className="input-field h-10 bg-[var(--color-surface-2)] text-[length:var(--text-xs)] sm:text-[length:var(--text-sm)]"
            >
              <option value="">All Semesters (no active filter)</option>
              {SEMESTER_OPTIONS.map((sem) => (
                <option key={sem} value={String(sem)}>
                  Semester {sem}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={savingSemester || !isSemesterChanged}
            className={`inline-flex items-center justify-center gap-2 px-4 py-2 min-h-[40px] text-[length:var(--text-xs)] sm:text-[length:var(--text-sm)] font-medium transition-all shrink-0 ${
              savedSemester
                ? 'bg-emerald-600 text-white'
                : isSemesterChanged
                ? 'btn-primary active:scale-[0.98]'
                : 'bg-[var(--color-surface-2)] text-[var(--color-text-dim)] border border-[var(--color-border-light)] cursor-not-allowed opacity-75'
            }`}
          >
            {savingSemester ? (
              <>
                <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent animate-spin" />
                Saving...
              </>
            ) : savedSemester ? (
              <>
                <Check size={14} />
                Saved!
              </>
            ) : (
              <>
                <Save size={14} />
                Save Semester
              </>
            )}
          </button>
        </form>

        {/* Impact Preview */}
        {!subjectsLoading && (
          <div className="mt-auto pt-4 border-t border-[var(--color-border)] space-y-3 min-h-[108px]">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[10px] font-mono uppercase tracking-[0.08em] text-[var(--color-text-dim)]">
                {isSemesterChanged ? 'Preview of Selected Semester' : 'Current Student Visibility'}
              </span>
              <div className="flex items-center gap-3 text-[11px] font-mono">
                <span className="text-[var(--color-text-muted)]">
                  {semesterImpact.visibleSubjects.length} subject{semesterImpact.visibleSubjects.length === 1 ? '' : 's'} shown on Home
                </span>
                {semesterImpact.hiddenSubjects.length > 0 && (
                  <span className="text-[var(--color-text-dim)]">
                    · {semesterImpact.hiddenSubjects.length} hidden
                  </span>
                )}
              </div>
            </div>

            {semesterImpact.visibleSubjects.length === 0 && (
              <div className="p-3 bg-[var(--color-amber-dim)] border border-[var(--color-amber)]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="flex items-start gap-2 text-xs text-[var(--color-text)] leading-relaxed">
                  <AlertTriangle size={14} className="text-[var(--color-amber)] shrink-0 mt-0.5" />
                  <span>
                    {semesterInput
                      ? `Semester ${semesterInput} has 0 subjects assigned — the subject filter bar on student Home will be hidden until you add subjects for Semester ${semesterInput}.`
                      : 'No subjects exist yet — the subject filter bar on student Home is hidden.'}
                  </span>
                </div>
                <Link
                  to="/admin/subjects"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] text-[11px] font-mono uppercase tracking-[0.04em] border border-[var(--color-amber)]/50 text-[var(--color-amber)] hover:bg-[var(--color-amber)]/10 transition-colors shrink-0 self-start sm:self-center"
                >
                  Manage Subjects
                  <ArrowRight size={12} />
                </Link>
              </div>
            )}

            {!postsLoading && semesterImpact.activePostsOtherSemester > 0 && (
              <div className="p-3 bg-[var(--color-surface-2)]/70 border border-[var(--color-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
                  <strong className="text-[var(--color-text)] font-medium">
                    {semesterImpact.activePostsOtherSemester} published post{semesterImpact.activePostsOtherSemester === 1 ? '' : 's'}
                  </strong>{' '}
                  {semesterImpact.activePostsOtherSemester === 1 ? 'belongs' : 'belong'} to a different semester than Semester {semesterInput}. Archive them when starting a new term.
                </p>
                <Link
                  to="/admin/posts?status=published"
                  className="inline-flex items-center gap-1 text-[11px] font-mono uppercase tracking-[0.04em] text-[var(--color-amber)] hover:underline shrink-0 self-start sm:self-center"
                >
                  Review Posts
                  <ArrowRight size={12} />
                </Link>
              </div>
            )}

            {semesterImpact.visibleSubjects.length > 0 && (postsLoading || semesterImpact.activePostsOtherSemester === 0) && (
              <div className="text-xs text-[var(--color-text-muted)] flex flex-wrap gap-x-4 gap-y-1">
                <span>
                  Home filter chips:{' '}
                  <strong className="text-[var(--color-text)] font-medium">
                    {semesterImpact.visibleSubjects.map((s) => s.code || s.name).join(', ')}
                  </strong>
                </span>
                {!postsLoading && (
                  <span>
                    Published posts: <strong className="text-[var(--color-text)] font-medium">{semesterImpact.activePostsTotal}</strong>
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* College Material Section */}
      <div className="border border-[var(--color-border)] bg-[var(--color-surface)] p-4 sm:p-6 flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 sm:w-10 sm:h-10 bg-[var(--color-amber-dim)] flex items-center justify-center shrink-0 border border-[var(--color-border)]">
              <FolderOpen size={18} className="text-[var(--color-amber)]" />
            </div>
            <div>
              <h3 className="text-[length:var(--text-sm)] sm:text-[length:var(--text-base)] font-medium text-[var(--color-text)] tracking-[0.005em]">
                College Study Material & Resources Link
              </h3>
              <p className="text-[11px] sm:text-[length:var(--text-xs)] text-[var(--color-text-muted)] mt-0.5 font-light">
                Visible to all students in the top header between <span className="font-medium text-[var(--color-text)]">Archive</span> and <span className="font-medium text-[var(--color-text)]">Theme</span> toggle.
              </p>
            </div>
          </div>
          {isDefault && (
            <span className="hidden sm:inline-flex text-[9px] px-2 py-0.5 bg-[var(--color-surface-2)] text-[var(--color-text-dim)] border border-[var(--color-border)] uppercase tracking-[0.06em] font-medium shrink-0">
              Default Link
            </span>
          )}
        </div>

        {/* Informational callout */}
        <div className="p-3 bg-[var(--color-surface-2)]/60 border-l-2 border-[var(--color-amber)] text-[length:var(--text-xs)] text-[var(--color-text-muted)] leading-relaxed">
          Students can click this header button at any time to open the centralized Google Drive folder or batch repository containing semester notes, syllabus, and study material.
        </div>

        {/* Form */}
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="material-url"
              className="block text-[11px] uppercase tracking-[0.08em] font-medium text-[var(--color-text-dim)]"
            >
              Google Drive or Vault URL
            </label>
            <div className="relative">
              <input
                id="material-url"
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="https://drive.google.com/drive/folders/..."
                className={`w-full h-10 px-3 bg-[var(--color-surface-2)] border text-[length:var(--text-xs)] sm:text-[length:var(--text-sm)] text-[var(--color-text)] placeholder:text-[var(--color-text-dim)] focus:outline-none transition-colors font-mono ${
                  urlInput && !urlValid
                    ? 'border-red-500 focus:border-red-400'
                    : 'border-[var(--color-border)] focus:border-[var(--color-border-light)]'
                }`}
              />
            </div>
            {urlInput && !urlValid && (
              <p className="flex items-center gap-1.5 text-red-400 text-[11px] mt-1">
                <AlertCircle size={13} />
                Please enter a valid URL starting with http:// or https://
              </p>
            )}
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-2">
              {/* Test link button */}
              <a
                href={urlValid ? urlInput.trim() : '#'}
                target={urlValid ? '_blank' : undefined}
                rel={urlValid ? 'noopener noreferrer' : undefined}
                className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-[length:var(--text-xs)] border transition-colors ${
                  urlValid
                    ? 'border-[var(--color-border)] text-[var(--color-text)] hover:bg-[var(--color-surface-2)] active:scale-[0.98]'
                    : 'border-[var(--color-border)] text-[var(--color-text-dim)] cursor-not-allowed opacity-50'
                }`}
                onClick={(e) => {
                  if (!urlValid) e.preventDefault();
                }}
                title={urlValid ? 'Open link in a new tab to test' : 'Enter valid URL to test'}
              >
                <ExternalLink size={14} />
                Test Link
              </a>

              {/* Reset to Default */}
              {!isDefault && (
                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-[length:var(--text-xs)] border border-[var(--color-border)] text-[var(--color-text-muted)] hover:text-[var(--color-text)] hover:bg-[var(--color-surface-2)] transition-colors active:scale-[0.98]"
                  title="Reset to original Google Drive link"
                >
                  <RotateCcw size={13} />
                  Reset to Default
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={saving || !urlValid || !isChanged}
                className={`inline-flex items-center gap-2 px-4 py-2 min-h-[40px] text-[length:var(--text-xs)] sm:text-[length:var(--text-sm)] font-medium transition-all ${
                  savedSuccess
                    ? 'bg-emerald-600 text-white'
                    : isChanged && urlValid
                    ? 'btn-primary active:scale-[0.98]'
                    : 'bg-[var(--color-surface-2)] text-[var(--color-text-dim)] border border-[var(--color-border-light)] cursor-not-allowed opacity-75'
                }`}
              >
                {saving ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-current border-t-transparent animate-spin" />
                    Saving...
                  </>
                ) : savedSuccess ? (
                  <>
                    <Check size={14} />
                    Saved!
                  </>
                ) : (
                  <>
                    <Save size={14} />
                    Save Changes
                  </>
                )}
              </button>
            </div>
          </div>
        </form>

        {/* Live Preview Card */}
        <div className="mt-auto pt-4 border-t border-[var(--color-border)] min-h-[108px] flex flex-col">
          <span className="text-[10px] font-medium tracking-[0.08em] uppercase text-[var(--color-text-dim)] block mb-3">
            Header Placement Preview
          </span>
          <div className="flex items-center gap-2 p-3 bg-[var(--color-bg)] border border-[var(--color-border)]">
            <span className="text-[11px] font-light text-[var(--color-text-dim)]">Header bar:</span>
            <div className="flex items-center gap-1.5 ml-auto">
              <span className="px-2 py-1 text-[10px] border border-[var(--color-border)] text-[var(--color-text-dim)]">
                Archive
              </span>
              <div
                className="p-2 bg-[var(--color-amber-dim)] border border-[var(--color-amber)] text-[var(--color-amber)] flex items-center justify-center"
                title="College Study Material"
              >
                <FolderOpen size={16} />
              </div>
              <span className="px-2 py-1 text-[10px] border border-[var(--color-border)] text-[var(--color-text-dim)]">
                Theme
              </span>
              <span className="px-2 py-1 text-[10px] border border-[var(--color-border)] text-[var(--color-text-dim)]">
                Admin
              </span>
            </div>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}
